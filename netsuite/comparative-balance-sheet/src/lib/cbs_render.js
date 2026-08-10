/**
 * Comparative Balance Sheet - HTML/CSV rendering.
 *
 * Renders the flat row structure produced by cbs_data.buildComparativeBalanceSheet
 * as an HTML table styled to resemble the native Balance Sheet report layout
 * (section headers, indented accounts, subtotals, double-ruled grand totals),
 * plus a CSV export.
 *
 * @NApiVersion 2.1
 * @NModuleScope SameAccount
 */
define(['N/format'], function (format) {

    function fmtCurrency(n) {
        var negative = n < 0;
        var abs = Math.abs(Math.round(n * 100) / 100);
        var str = abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        return negative ? '(' + str + ')' : str;
    }

    function fmtDateLabel(d) {
        return format.format({ value: d, type: format.Type.DATE });
    }

    function fmtPct(n) {
        if (!isFinite(n)) return 'N/A';
        var sign = n < 0 ? '-' : '';
        return sign + Math.abs(Math.round(n * 10) / 10).toFixed(1) + '%';
    }

    function escapeHtml(str) {
        return String(str).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    /**
     * @param {Object} report - from cbs_data.buildComparativeBalanceSheet
     * @param {boolean} showVariance
     * @param {Object} fieldIds - { action, detailAccount, detailDate } custpage_* field
     *   IDs, interpolated into the drill-down fetch() call so it hits this same
     *   Suitelet deployment with the right query params.
     */
    function buildBalanceSheetHtml(report, showVariance, fieldIds) {
        var dateLabels = report.dates.map(fmtDateLabel);
        var colCount = dateLabels.length;
        var showVarianceCols = showVariance && colCount === 2;

        var html = [];
        html.push('<style>');
        html.push('.cbs-wrap{font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#333;max-width:1000px;}');
        html.push('.cbs-table{border-collapse:collapse;width:100%;}');
        html.push('.cbs-table th{border-bottom:2px solid #444;padding:4px 8px;text-align:right;}');
        html.push('.cbs-table th:first-child, .cbs-table td:first-child{text-align:left;}');
        html.push('.cbs-table td{padding:2px 8px;text-align:right;white-space:nowrap;}');
        html.push('.cbs-header td{font-weight:bold;background:#f2f2f2;padding-top:10px;}');
        html.push('.cbs-group td{font-weight:bold;font-style:italic;}');
        html.push('.cbs-group{cursor:pointer;}');
        html.push('.cbs-group:hover td{background:#f7f7f7;}');
        html.push('.cbs-caret{display:inline-block;width:1em;}');
        html.push('.cbs-subtotal td{border-top:1px solid #999;font-weight:bold;}');
        html.push('.cbs-total td{border-top:2px double #333;border-bottom:3px double #333;font-weight:bold;}');
        html.push('.cbs-indent-1{padding-left:20px !important;}');
        html.push('.cbs-indent-2{padding-left:36px !important;}');
        html.push('.cbs-indent-3{padding-left:52px !important;}');
        html.push('.cbs-indent-4{padding-left:68px !important;}');
        html.push('.cbs-neg{color:#b00020;}');
        html.push('.cbs-warn{color:#b00020;font-weight:bold;}');
        html.push('.cbs-drillable{cursor:pointer;text-decoration:underline dotted;text-underline-offset:3px;}');
        html.push('.cbs-drillable:hover{background:#eef4ff;}');
        html.push('.cbs-detail-row td{background:#fafafa;padding:10px 16px;white-space:normal;text-align:left;}');
        html.push('.cbs-loading{color:#666;font-style:italic;}');
        html.push('.cbs-detail-table{border-collapse:collapse;font-size:11px;width:100%;margin-top:4px;}');
        html.push('.cbs-detail-table th{text-align:left;border-bottom:1px solid #ccc;padding:3px 8px;white-space:nowrap;}');
        html.push('.cbs-detail-table td{padding:3px 8px;border-bottom:1px solid #eee;white-space:nowrap;}');
        html.push('.cbs-detail-table td.cbs-detail-num{text-align:right;}');
        html.push('.cbs-detail-table td.cbs-detail-memo{white-space:normal;max-width:260px;}');
        html.push('.cbs-detail-caption{font-weight:bold;margin-bottom:4px;}');
        html.push('.cbs-detail-empty{color:#666;font-style:italic;}');
        html.push('</style>');

        html.push('<div class="cbs-wrap"><table class="cbs-table" id="cbs-table"><thead><tr><th>Account</th>');
        dateLabels.forEach(function (l) { html.push('<th>As of ' + l + '</th>'); });
        if (showVarianceCols) html.push('<th>Variance $</th><th>Variance %</th>');
        html.push('</tr></thead><tbody>');

        report.rows.forEach(function (row) {
            var rowAttrs = '';
            if (row.type === 'group' && row.groupId) {
                rowAttrs = ' data-cbs-group-row="' + escapeHtml(row.groupId) + '"';
            } else if (row.groupId) {
                rowAttrs = ' data-cbs-member="' + escapeHtml(row.groupId) + '"';
            }
            html.push('<tr class="cbs-' + row.type + '"' + rowAttrs + '>');

            var indentClass = row.indent ? 'cbs-indent-' + Math.min(row.indent, 4) : '';
            var labelHtml = escapeHtml(row.label);
            if (row.type === 'group') {
                labelHtml = '<span class="cbs-caret">▾</span> ' + labelHtml;
            }
            html.push('<td class="' + indentClass + '">' + labelHtml + '</td>');

            row.values.forEach(function (v, idx) {
                var drillable = row.type === 'account' && row.acctId;
                var cls = (v < 0 ? 'cbs-neg' : '') + (drillable ? ' cbs-drillable' : '');
                var attrs = drillable
                    ? ' data-cbs-drill="1" data-cbs-acct="' + escapeHtml(String(row.acctId)) + '" data-cbs-date="' + escapeHtml(report.dateStrings[idx]) + '"'
                    : '';
                html.push('<td class="' + cls + '"' + attrs + '>' + fmtCurrency(v) + '</td>');
            });

            if (showVarianceCols) {
                if (row.values.length === 2) {
                    var diff = row.values[1] - row.values[0];
                    var pct = row.values[0] !== 0 ? (diff / Math.abs(row.values[0])) * 100 : (diff === 0 ? 0 : Infinity);
                    var diffCls = diff < 0 ? 'cbs-neg' : '';
                    html.push('<td class="' + diffCls + '">' + fmtCurrency(diff) + '</td>');
                    html.push('<td class="' + diffCls + '">' + fmtPct(pct) + '</td>');
                } else {
                    html.push('<td></td><td></td>');
                }
            }
            html.push('</tr>');
        });

        html.push('</tbody></table>');

        var isOutOfBalance = report.outOfBalance.some(function (v) { return Math.abs(v) > 0.01; });
        if (isOutOfBalance) {
            html.push('<p class="cbs-warn">Report is out of balance by ' +
                report.outOfBalance.map(fmtCurrency).join(' / ') +
                ' for one or more columns. Reconcile against the native Balance Sheet report before ' +
                'trusting these figures — check subsidiary/multi-book filters and sign conventions.</p>');
        }

        html.push('</div>');
        html.push(buildInteractionScript(fieldIds));
        return html.join('');
    }

    /**
     * Client-side behavior for the report: click a group row to collapse/expand
     * its member accounts, click an account's amount cell to fetch and inline the
     * underlying transaction detail from this same Suitelet (action=detail).
     * Field IDs are interpolated server-side (our own constants, not user input).
     */
    function buildInteractionScript(fieldIds) {
        var js = [];
        js.push('<script>');
        js.push('(function () {');
        js.push('  var ACTION_FIELD = ' + JSON.stringify(fieldIds.action) + ';');
        js.push('  var DETAIL_ACCOUNT_FIELD = ' + JSON.stringify(fieldIds.detailAccount) + ';');
        js.push('  var DETAIL_DATE_FIELD = ' + JSON.stringify(fieldIds.detailDate) + ';');
        js.push('  var table = document.getElementById("cbs-table");');
        js.push('  if (!table || table.getAttribute("data-cbs-bound") === "1") return;');
        js.push('  table.setAttribute("data-cbs-bound", "1");');
        js.push('  var colCount = table.querySelectorAll("thead th").length;');
        js.push('  table.addEventListener("click", function (evt) {');
        js.push('    var groupRow = evt.target.closest("tr[data-cbs-group-row]");');
        js.push('    if (groupRow) { toggleGroup(groupRow); return; }');
        js.push('    var drillCell = evt.target.closest("td[data-cbs-drill]");');
        js.push('    if (drillCell) { toggleDrill(drillCell); }');
        js.push('  });');
        js.push('  function toggleGroup(groupRow) {');
        js.push('    var groupId = groupRow.getAttribute("data-cbs-group-row");');
        js.push('    var collapsed = groupRow.getAttribute("data-cbs-collapsed") === "1";');
        js.push('    var members = table.querySelectorAll(\'tr[data-cbs-member="\' + groupId + \'"]\');');
        js.push('    members.forEach(function (r) { r.style.display = collapsed ? "" : "none"; });');
        js.push('    groupRow.setAttribute("data-cbs-collapsed", collapsed ? "0" : "1");');
        js.push('    var caret = groupRow.querySelector(".cbs-caret");');
        js.push('    if (caret) caret.textContent = collapsed ? "▾" : "▸";');
        js.push('  }');
        js.push('  function toggleDrill(cell) {');
        js.push('    var acctId = cell.getAttribute("data-cbs-acct");');
        js.push('    var dateStr = cell.getAttribute("data-cbs-date");');
        js.push('    var row = cell.closest("tr");');
        js.push('    var detailId = "cbs-detail-" + acctId + "-" + dateStr;');
        js.push('    var existing = document.getElementById(detailId);');
        js.push('    if (existing) { existing.style.display = existing.style.display === "none" ? "" : "none"; return; }');
        js.push('    var newRow = document.createElement("tr");');
        js.push('    newRow.id = detailId;');
        js.push('    newRow.className = "cbs-detail-row";');
        js.push('    var parentGroup = row.getAttribute("data-cbs-member");');
        js.push('    if (parentGroup) { newRow.setAttribute("data-cbs-member", parentGroup); newRow.style.display = row.style.display; }');
        js.push('    var td = document.createElement("td");');
        js.push('    td.colSpan = colCount;');
        js.push('    td.innerHTML = \'<div class="cbs-loading">Loading transactions\\u2026</div>\';');
        js.push('    newRow.appendChild(td);');
        js.push('    row.parentNode.insertBefore(newRow, row.nextSibling);');
        js.push('    var qs = new URLSearchParams(window.location.search);');
        js.push('    qs.set(ACTION_FIELD, "detail");');
        js.push('    qs.set(DETAIL_ACCOUNT_FIELD, acctId);');
        js.push('    qs.set(DETAIL_DATE_FIELD, dateStr);');
        js.push('    fetch(window.location.pathname + "?" + qs.toString())');
        js.push('      .then(function (r) { return r.text(); })');
        js.push('      .then(function (html) { td.innerHTML = html; })');
        js.push('      .catch(function () { td.innerHTML = \'<div class="cbs-warn">Failed to load transaction detail.</div>\'; });');
        js.push('  }');
        js.push('})();');
        js.push('</script>');
        return js.join('');
    }

    /**
     * Renders the drill-down fragment (not a full page) returned by the Suitelet's
     * action=detail branch: a small table of posting transactions for one account
     * as of one date, each linking to the transaction record where a link could be
     * resolved (see cbs_links.buildTransactionUrl).
     */
    function buildTransactionDetailHtml(detailRows, meta) {
        var html = [];
        html.push('<div class="cbs-detail-caption">' + escapeHtml(meta.accountLabel) +
            ' — transactions through ' + escapeHtml(meta.dateLabel) +
            (detailRows.length >= meta.rowLimit ? ' (showing most recent ' + meta.rowLimit + ')' : '') + '</div>');

        if (!detailRows.length) {
            html.push('<div class="cbs-detail-empty">No posting transactions found.</div>');
            return html.join('');
        }

        html.push('<table class="cbs-detail-table"><thead><tr>' +
            '<th>Date</th><th>Type</th><th>Number</th><th>Name</th><th>Memo</th>' +
            '<th class="cbs-detail-num">Debit</th><th class="cbs-detail-num">Credit</th><th></th>' +
            '</tr></thead><tbody>');

        var totalDebit = 0;
        var totalCredit = 0;
        detailRows.forEach(function (r) {
            totalDebit += r.debit;
            totalCredit += r.credit;
            var numberCell = r.url
                ? '<a href="' + escapeHtml(r.url) + '" target="_blank" rel="noopener">' + escapeHtml(r.documentNumber || '(no number)') + '</a>'
                : escapeHtml(r.documentNumber || '(no number)');
            html.push('<tr>' +
                '<td>' + escapeHtml(fmtDateLabel(new Date(r.trandate))) + '</td>' +
                '<td>' + escapeHtml(r.tranTypeDisplay || r.tranType || '') + '</td>' +
                '<td>' + numberCell + '</td>' +
                '<td>' + escapeHtml(r.entityName || '') + '</td>' +
                '<td class="cbs-detail-memo">' + escapeHtml(r.memo || '') + '</td>' +
                '<td class="cbs-detail-num">' + (r.debit ? fmtCurrency(r.debit) : '') + '</td>' +
                '<td class="cbs-detail-num">' + (r.credit ? fmtCurrency(r.credit) : '') + '</td>' +
                '<td>' + (r.url ? '<a href="' + escapeHtml(r.url) + '" target="_blank" rel="noopener">Open ↗</a>' : '') + '</td>' +
                '</tr>');
        });

        html.push('<tr><td colspan="5" style="text-align:right;font-weight:bold;">Total</td>' +
            '<td class="cbs-detail-num" style="font-weight:bold;">' + fmtCurrency(totalDebit) + '</td>' +
            '<td class="cbs-detail-num" style="font-weight:bold;">' + fmtCurrency(totalCredit) + '</td><td></td></tr>');

        html.push('</tbody></table>');
        return html.join('');
    }

    function csvEscape(v) {
        var s = String(v);
        if (/[",\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
        return s;
    }

    function buildCsv(report) {
        var lines = [];
        var header = ['Account'].concat(report.dates.map(fmtDateLabel));
        lines.push(header.map(csvEscape).join(','));
        report.rows.forEach(function (row) {
            var line = [row.label].concat(row.values.map(function (v) { return v.toFixed(2); }));
            lines.push(line.map(csvEscape).join(','));
        });
        return lines.join('\n');
    }

    return {
        buildBalanceSheetHtml: buildBalanceSheetHtml,
        buildTransactionDetailHtml: buildTransactionDetailHtml,
        buildCsv: buildCsv,
        escapeHtml: escapeHtml
    };
});
