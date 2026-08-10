/**
 * Comparative Balance Sheet - data engine.
 *
 * Computes cumulative (since-inception) balance-sheet account balances as of an
 * arbitrary date via SuiteQL against transactionAccountingLine, and assembles a
 * flat, render-ready row structure covering one or more "as of" date columns.
 *
 * ⚠️ Sign convention assumption: transactionAccountingLine.amount is treated as
 * debit-positive (amount = debit - credit). Asset balances are used as-is;
 * liability/equity/income-statement balances (credit-normal) are sign-flipped.
 * Reconcile totals against the native Balance Sheet report in sandbox before
 * relying on this for financial reporting.
 *
 * @NApiVersion 2.1
 * @NModuleScope SameAccount
 */
define(['N/query', 'N/log', './cbs_constants'], function (query, log, constants) {

    var BS_TYPES = constants.ACCOUNT_TYPES.ASSET
        .concat(constants.ACCOUNT_TYPES.LIABILITY_CURRENT)
        .concat(constants.ACCOUNT_TYPES.LIABILITY_LONGTERM)
        .concat(constants.ACCOUNT_TYPES.EQUITY);

    function placeholders(count) {
        var arr = [];
        for (var i = 0; i < count; i++) arr.push('?');
        return arr.join(',');
    }

    /**
     * N/query.runSuiteQL() bind params do not accept native JS Date objects
     * (attempting to do so fails at runtime with "invalid type argument").
     * Dates must be bound as strings and compared via TO_DATE(?, 'YYYY-MM-DD')
     * in the SQL text. Built from local getFullYear/Month/Date (not
     * toISOString, which is UTC-based and can shift the date by a day).
     */
    function toSqlDate(date) {
        var pad = function (n) { return n < 10 ? '0' + n : String(n); };
        return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
    }

    /**
     * Finds the fiscal year start date for the fiscal year containing asOfDate by
     * walking the accountingperiod hierarchy (period -> parent fiscal year period).
     * Falls back to calendar-year Jan 1 if no matching period is configured — this
     * fallback should be treated as a data-setup warning, not a correct result.
     */
    function getFiscalYearStart(asOfDate) {
        var sql = [
            'SELECT yr.startdate AS yearstart',
            'FROM accountingPeriod p',
            'JOIN accountingPeriod yr ON yr.id = p.parent',
            "WHERE p.isyear = 'F' AND p.isquarter = 'F'",
            "  AND p.startdate <= TO_DATE(?, 'YYYY-MM-DD') AND p.enddate >= TO_DATE(?, 'YYYY-MM-DD')"
        ].join(' ');

        var asOfDateStr = toSqlDate(asOfDate);
        var results = query.runSuiteQL({ query: sql, params: [asOfDateStr, asOfDateStr] }).asMappedResults();

        if (results.length && results[0].yearstart) {
            return new Date(results[0].yearstart);
        }

        log.audit({
            title: 'CBS: fiscal year lookup fallback',
            details: 'No accounting period covers ' + asOfDate + '. Falling back to calendar-year Jan 1. ' +
                'Verify Setup > Accounting > Manage Accounting Periods for gaps or a non-monthly base period.'
        });
        return new Date(asOfDate.getFullYear(), 0, 1);
    }

    /**
     * Cumulative (since-inception) balance-sheet account balances as of asOfDate.
     * Governance: one query.runSuiteQL() call (~10 units).
     */
    function getAccountBalancesAsOf(asOfDate, subsidiaryId) {
        var assetTypes = constants.ACCOUNT_TYPES.ASSET;
        var assetPh = placeholders(assetTypes.length);
        var allPh = placeholders(BS_TYPES.length);

        var params = [].concat(assetTypes, BS_TYPES, [constants.PRIMARY_ACCOUNTING_BOOK_ID, toSqlDate(asOfDate)]);

        var subsidiaryFilter = '';
        if (subsidiaryId) {
            subsidiaryFilter = ' AND tl.subsidiary = ? ';
            params.push(subsidiaryId);
        }

        var sql = 'SELECT a.id AS accountid, a.acctnumber AS acctnumber, a.fullname AS fullname, ' +
            'a.accttype AS accttype, a.parent AS parentid, ' +
            'SUM(CASE WHEN a.accttype IN (' + assetPh + ') THEN tal.amount ELSE -tal.amount END) AS balance ' +
            'FROM transactionAccountingLine tal ' +
            'JOIN transaction t ON t.id = tal.transaction ' +
            'JOIN transactionLine tl ON tl.transaction = tal.transaction AND tl.id = tal.transactionline ' +
            'JOIN account a ON a.id = tal.account ' +
            "WHERE tal.posting = 'T' " +
            '  AND a.accttype IN (' + allPh + ') ' +
            '  AND tal.accountingbook = ? ' +
            "  AND t.trandate <= TO_DATE(?, 'YYYY-MM-DD') " +
            subsidiaryFilter +
            'GROUP BY a.id, a.acctnumber, a.fullname, a.accttype, a.parent';

        var results = query.runSuiteQL({ query: sql, params: params }).asMappedResults();

        var balances = {};
        results.forEach(function (row) {
            balances[row.accountid] = {
                id: row.accountid,
                number: row.acctnumber,
                name: row.fullname,
                type: row.accttype,
                parentId: row.parentid,
                balance: Number(row.balance) || 0
            };
        });
        return balances;
    }

    /**
     * Net Income for the current (open) fiscal year through asOfDate, computed from
     * Income/COGS/Expense/OthIncome/OthExpense postings. Mirrors the dynamic "Net
     * Income" line the native report shows for the not-yet-closed fiscal year.
     * Governance: two query.runSuiteQL() calls (fiscal year lookup + aggregate, ~20 units).
     */
    function getNetIncomeAsOf(asOfDate, subsidiaryId) {
        var fiscalYearStart = getFiscalYearStart(asOfDate);
        var isTypes = constants.ACCOUNT_TYPES.INCOME_STATEMENT;
        var ph = placeholders(isTypes.length);

        var params = [].concat(isTypes, [
            constants.PRIMARY_ACCOUNTING_BOOK_ID,
            toSqlDate(fiscalYearStart),
            toSqlDate(asOfDate)
        ]);

        var subsidiaryFilter = '';
        if (subsidiaryId) {
            subsidiaryFilter = ' AND tl.subsidiary = ? ';
            params.push(subsidiaryId);
        }

        var sql = 'SELECT SUM(-tal.amount) AS netincome ' +
            'FROM transactionAccountingLine tal ' +
            'JOIN transaction t ON t.id = tal.transaction ' +
            'JOIN transactionLine tl ON tl.transaction = tal.transaction AND tl.id = tal.transactionline ' +
            'JOIN account a ON a.id = tal.account ' +
            "WHERE tal.posting = 'T' " +
            '  AND a.accttype IN (' + ph + ') ' +
            '  AND tal.accountingbook = ? ' +
            "  AND t.trandate BETWEEN TO_DATE(?, 'YYYY-MM-DD') AND TO_DATE(?, 'YYYY-MM-DD') " +
            subsidiaryFilter;

        var results = query.runSuiteQL({ query: sql, params: params }).asMappedResults();
        return (results.length && results[0].netincome != null) ? Number(results[0].netincome) : 0;
    }

    /**
     * Individual posting transactions behind one account's balance as of a date —
     * the data source for the report's drill-down. Capped to the most recent
     * DETAIL_ROW_LIMIT rows (see cbs_constants.js) since a cumulative-since-inception
     * balance can be backed by a very long posting history.
     * Governance: one query.runSuiteQL() call (~10 units), fetched on demand per click.
     *
     * @param {number|string} accountId
     * @param {string} asOfDateStr - 'YYYY-MM-DD', already formatted by the caller
     *   (typically report.dateStrings[idx] from buildComparativeBalanceSheet, so it
     *   matches the exact date used to compute the balance being drilled into).
     * @param {number|string} [subsidiaryId]
     */
    function getAccountTransactionDetail(accountId, asOfDateStr, subsidiaryId) {
        var params = [constants.PRIMARY_ACCOUNTING_BOOK_ID, accountId, asOfDateStr];

        var subsidiaryFilter = '';
        if (subsidiaryId) {
            subsidiaryFilter = ' AND tl.subsidiary = ? ';
            params.push(subsidiaryId);
        }

        var sql = 'SELECT t.id AS transactionid, t.tranid AS documentnumber, t.trandate AS trandate, ' +
            't.type AS trantype, BUILTIN.DF(t.type) AS trantypedisplay, BUILTIN.DF(t.entity) AS entityname, ' +
            'tl.memo AS memo, tal.amount AS amount ' +
            'FROM transactionAccountingLine tal ' +
            'JOIN transaction t ON t.id = tal.transaction ' +
            'JOIN transactionLine tl ON tl.transaction = tal.transaction AND tl.id = tal.transactionline ' +
            "WHERE tal.posting = 'T' " +
            '  AND tal.accountingbook = ? ' +
            '  AND tal.account = ? ' +
            "  AND t.trandate <= TO_DATE(?, 'YYYY-MM-DD') " +
            subsidiaryFilter +
            'ORDER BY t.trandate DESC, t.id DESC ' +
            'FETCH FIRST ' + constants.DETAIL_ROW_LIMIT + ' ROWS ONLY';

        var results = query.runSuiteQL({ query: sql, params: params }).asMappedResults();

        return results.map(function (row) {
            var amount = Number(row.amount) || 0;
            return {
                transactionId: row.transactionid,
                documentNumber: row.documentnumber,
                trandate: row.trandate,
                tranType: row.trantype,
                tranTypeDisplay: row.trantypedisplay,
                entityName: row.entityname,
                memo: row.memo,
                debit: amount > 0 ? amount : 0,
                credit: amount < 0 ? -amount : 0
            };
        });
    }

    function depthOf(fullname) {
        return (String(fullname).match(/:/g) || []).length;
    }

    /**
     * Assembles the full comparative balance sheet as a flat array of render-ready
     * rows, one value per date column, for the given list of "as of" dates.
     */
    function buildComparativeBalanceSheet(dateList, subsidiaryId, includeZero) {
        var columnsData = dateList.map(function (d) {
            return {
                date: d,
                balances: getAccountBalancesAsOf(d, subsidiaryId),
                netIncome: getNetIncomeAsOf(d, subsidiaryId)
            };
        });

        var acctMeta = {};
        columnsData.forEach(function (col) {
            Object.keys(col.balances).forEach(function (id) {
                if (!acctMeta[id]) acctMeta[id] = col.balances[id];
            });
        });

        var rows = [];

        function pushSection(section) {
            var acctIds = Object.keys(acctMeta)
                .filter(function (id) { return section.types.indexOf(acctMeta[id].type) !== -1; })
                .sort(function (a, b) { return acctMeta[a].name.localeCompare(acctMeta[b].name); });

            var acctRows = [];
            acctIds.forEach(function (id) {
                var values = columnsData.map(function (col) {
                    return col.balances[id] ? col.balances[id].balance : 0;
                });
                var allZero = values.every(function (v) { return Math.abs(v) < 0.005; });
                if (allZero && !includeZero) return;
                acctRows.push({
                    type: 'account',
                    label: acctMeta[id].number ? (acctMeta[id].number + ' ' + acctMeta[id].name) : acctMeta[id].name,
                    indent: 2 + depthOf(acctMeta[id].name),
                    values: values,
                    groupId: section.key,
                    acctId: id
                });
            });

            if (!acctRows.length) return null;

            rows.push({ type: 'group', label: section.label, indent: 1, values: [], groupId: section.key });
            acctRows.forEach(function (r) { rows.push(r); });

            var subtotal = columnsData.map(function (col, idx) {
                return acctRows.reduce(function (sum, r) { return sum + r.values[idx]; }, 0);
            });
            rows.push({ type: 'subtotal', label: 'Total ' + section.label, indent: 1, values: subtotal });
            return subtotal;
        }

        function sumTotals(totalsList, colCount) {
            var out = [];
            for (var idx = 0; idx < colCount; idx++) {
                out.push(totalsList.reduce(function (sum, t) { return sum + t[idx]; }, 0));
            }
            return out;
        }

        var colCount = columnsData.length;

        rows.push({ type: 'header', label: 'ASSETS', values: [] });
        var assetTotals = constants.SECTIONS.filter(function (s) { return s.group === 'ASSET'; })
            .map(pushSection).filter(Boolean);
        var totalAssets = sumTotals(assetTotals, colCount);
        rows.push({ type: 'total', label: 'TOTAL ASSETS', indent: 0, values: totalAssets });

        rows.push({ type: 'header', label: 'LIABILITIES', values: [] });
        var liabTotals = constants.SECTIONS.filter(function (s) { return s.group === 'LIABILITY'; })
            .map(pushSection).filter(Boolean);
        var totalLiabilities = sumTotals(liabTotals, colCount);
        rows.push({ type: 'subtotal', label: 'Total Liabilities', indent: 0, values: totalLiabilities });

        rows.push({ type: 'header', label: 'EQUITY', values: [] });
        var equityTotals = constants.SECTIONS.filter(function (s) { return s.group === 'EQUITY'; })
            .map(pushSection).filter(Boolean);
        var netIncomeValues = columnsData.map(function (col) { return col.netIncome; });
        rows.push({ type: 'account', label: 'Net Income (Current Fiscal Year)', indent: 2, values: netIncomeValues });
        var totalEquity = sumTotals(equityTotals, colCount).map(function (v, idx) { return v + netIncomeValues[idx]; });
        rows.push({ type: 'subtotal', label: 'Total Equity', indent: 0, values: totalEquity });

        var totalLiabAndEquity = totalLiabilities.map(function (v, idx) { return v + totalEquity[idx]; });
        rows.push({ type: 'total', label: 'TOTAL LIABILITIES & EQUITY', indent: 0, values: totalLiabAndEquity });

        var outOfBalance = totalAssets.map(function (v, idx) {
            return Math.round((v - totalLiabAndEquity[idx]) * 100) / 100;
        });

        return {
            dates: dateList,
            dateStrings: dateList.map(toSqlDate),
            rows: rows,
            totalAssets: totalAssets,
            totalLiabAndEquity: totalLiabAndEquity,
            outOfBalance: outOfBalance
        };
    }

    return {
        buildComparativeBalanceSheet: buildComparativeBalanceSheet,
        getAccountBalancesAsOf: getAccountBalancesAsOf,
        getNetIncomeAsOf: getNetIncomeAsOf,
        getFiscalYearStart: getFiscalYearStart,
        getAccountTransactionDetail: getAccountTransactionDetail
    };
});
