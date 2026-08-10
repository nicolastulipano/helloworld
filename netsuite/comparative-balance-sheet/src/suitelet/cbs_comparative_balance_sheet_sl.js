/**
 * Comparative Balance Sheet Suitelet.
 *
 * Renders a Balance Sheet in the same section layout as NetSuite's native standard
 * report (Assets / Liabilities / Equity, indented accounts, subtotals, grand totals),
 * with the added ability to compare the balance "as of" any two arbitrary dates
 * side by side, plus variance $ and variance % columns.
 *
 * @NApiVersion 2.1
 * @NScriptType Suitelet
 * @NModuleScope SameAccount
 */
define([
    'N/ui/serverWidget',
    'N/format',
    'N/runtime',
    'N/search',
    'N/log',
    '../lib/cbs_constants',
    '../lib/cbs_data',
    '../lib/cbs_render',
    '../lib/cbs_links'
], function (serverWidget, format, runtime, search, log, constants, bsData, bsRender, bsLinks) {

    var F = constants.FIELDS;

    function onRequest(context) {
        var params = context.request.parameters;
        var action = params[F.ACTION];

        try {
            if (action === 'csv') {
                serveCsv(params);
                return;
            }
            if (action === 'detail') {
                serveDetail(params);
                return;
            }

            renderForm(context, params);
        } catch (e) {
            log.error({ title: 'CBS Suitelet error', details: e });

            if (action === 'detail') {
                context.response.write({
                    output: '<div class="cbs-warn">Error loading transaction detail: ' +
                        bsRender.escapeHtml(e.message || e.toString()) + '</div>'
                });
                return;
            }
            if (action === 'csv') {
                context.response.write({ output: 'Error generating CSV: ' + (e.message || e.toString()) });
                return;
            }

            var errorForm = serverWidget.createForm({ title: 'Comparative Balance Sheet - Error' });
            var errorFld = errorForm.addField({
                id: 'custpage_cbs_error',
                type: serverWidget.FieldType.INLINEHTML,
                label: 'Error'
            });
            errorFld.defaultValue = '<p style="color:#b00020;">An error occurred generating the report: ' +
                bsRender.escapeHtml(e.message || e.toString()) + '</p>';
            context.response.writePage(errorForm);
        }

        function serveCsv(csvParams) {
            var dates = resolveDates(csvParams);
            var subsidiaryId = csvParams[F.SUBSIDIARY] || null;
            var includeZero = csvParams[F.INCLUDE_ZERO] === 'T';

            var report = bsData.buildComparativeBalanceSheet(dates, subsidiaryId, includeZero);
            var csv = bsRender.buildCsv(report);

            context.response.setHeader({
                name: 'Content-Disposition',
                value: 'attachment; filename="balance-sheet-comparative.csv"'
            });
            context.response.write({ output: csv });
        }

        /**
         * AJAX fragment endpoint backing the report's drill-down: given an account
         * and a date (already 'YYYY-MM-DD', from report.dateStrings on the client
         * side), returns just the detail table HTML — not a full page — so the
         * client can inject it inline under the clicked row.
         */
        function serveDetail(detailParams) {
            var accountId = detailParams[F.DETAIL_ACCOUNT];
            var dateStr = detailParams[F.DETAIL_DATE];
            var subsidiaryId = detailParams[F.SUBSIDIARY] || null;

            if (!accountId || !dateStr) {
                context.response.write({ output: '<div class="cbs-warn">Missing account or date.</div>' });
                return;
            }

            var detailRows = bsData.getAccountTransactionDetail(accountId, dateStr, subsidiaryId);
            detailRows.forEach(function (r) {
                r.url = bsLinks.buildTransactionUrl(r.tranType, r.transactionId);
            });

            var dateParts = dateStr.split('-');
            var asOfDate = new Date(Number(dateParts[0]), Number(dateParts[1]) - 1, Number(dateParts[2]));
            var html = bsRender.buildTransactionDetailHtml(detailRows, {
                accountLabel: lookupAccountLabel(accountId),
                dateLabel: format.format({ value: asOfDate, type: format.Type.DATE }),
                rowLimit: constants.DETAIL_ROW_LIMIT
            });
            context.response.write({ output: html });
        }
    }

    /**
     * Governance: search.lookupFields() (~1 unit), called once per drill-down click.
     */
    function lookupAccountLabel(accountId) {
        try {
            var fields = search.lookupFields({
                type: 'account',
                id: accountId,
                columns: ['acctnumber', 'displaynamewithhierarchy']
            });
            var name = fields.displaynamewithhierarchy || '';
            return fields.acctnumber ? (fields.acctnumber + ' ' + name) : name;
        } catch (e) {
            return 'Account #' + accountId;
        }
    }

    function isOneWorld() {
        try {
            return runtime.isFeatureInEffect({ feature: 'SUBSIDIARIES' });
        } catch (e) {
            return false;
        }
    }

    function resolveDates(params) {
        var asOfDate = format.parse({ value: params[F.AS_OF_DATE], type: format.Type.DATE });
        var dates = [asOfDate];
        if (params[F.COMPARE_ENABLED] === 'T' && params[F.COMPARE_DATE]) {
            dates.push(format.parse({ value: params[F.COMPARE_DATE], type: format.Type.DATE }));
        }
        return dates;
    }

    function buildExportUrl(params) {
        var qs = Object.keys(params)
            .filter(function (k) { return k !== F.ACTION && params[k] !== ''; })
            .map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]); })
            .join('&');
        return '?' + qs + '&' + F.ACTION + '=csv';
    }

    function buildReportHtml(params) {
        var dates = resolveDates(params);
        var subsidiaryId = params[F.SUBSIDIARY] || null;
        var includeZero = params[F.INCLUDE_ZERO] === 'T';
        var showVariance = params[F.SHOW_VARIANCE] !== 'F';

        var report = bsData.buildComparativeBalanceSheet(dates, subsidiaryId, includeZero);
        var fieldIds = { action: F.ACTION, detailAccount: F.DETAIL_ACCOUNT, detailDate: F.DETAIL_DATE };
        var tableHtml = bsRender.buildBalanceSheetHtml(report, showVariance, fieldIds);
        var exportLink = '<p><a href="' + buildExportUrl(params) + '">Export to CSV</a></p>';

        return exportLink + tableHtml;
    }

    function renderForm(context, params) {
        var form = serverWidget.createForm({ title: 'Comparative Balance Sheet' });

        form.addFieldGroup({ id: 'custpage_cbs_grp_filters', label: 'Report Filters' });

        var subsidiaryField = null;
        if (isOneWorld()) {
            subsidiaryField = form.addField({
                id: F.SUBSIDIARY,
                type: serverWidget.FieldType.SELECT,
                label: 'Subsidiary',
                source: 'subsidiary',
                container: 'custpage_cbs_grp_filters'
            });
            if (params[F.SUBSIDIARY]) subsidiaryField.defaultValue = params[F.SUBSIDIARY];
        }

        var asOfField = form.addField({
            id: F.AS_OF_DATE,
            type: serverWidget.FieldType.DATE,
            label: 'As Of Date',
            container: 'custpage_cbs_grp_filters'
        });
        asOfField.isMandatory = true;
        asOfField.defaultValue = params[F.AS_OF_DATE] || format.format({ value: new Date(), type: format.Type.DATE });

        var compareField = form.addField({
            id: F.COMPARE_ENABLED,
            type: serverWidget.FieldType.CHECKBOX,
            label: 'Add Comparison Date',
            container: 'custpage_cbs_grp_filters'
        });
        if (params[F.COMPARE_ENABLED] === 'T') compareField.defaultValue = 'T';

        var compareDateField = form.addField({
            id: F.COMPARE_DATE,
            type: serverWidget.FieldType.DATE,
            label: 'Compare To Date',
            container: 'custpage_cbs_grp_filters'
        });
        if (params[F.COMPARE_DATE]) compareDateField.defaultValue = params[F.COMPARE_DATE];

        var showVarianceField = form.addField({
            id: F.SHOW_VARIANCE,
            type: serverWidget.FieldType.CHECKBOX,
            label: 'Show Variance ($ and %)',
            container: 'custpage_cbs_grp_filters'
        });
        showVarianceField.defaultValue = params[F.SHOW_VARIANCE] === 'F' ? 'F' : 'T';

        var includeZeroField = form.addField({
            id: F.INCLUDE_ZERO,
            type: serverWidget.FieldType.CHECKBOX,
            label: 'Include Zero-Balance Accounts',
            container: 'custpage_cbs_grp_filters'
        });
        if (params[F.INCLUDE_ZERO] === 'T') includeZeroField.defaultValue = 'T';

        var actionField = form.addField({
            id: F.ACTION,
            type: serverWidget.FieldType.TEXT,
            label: 'Action',
            container: 'custpage_cbs_grp_filters'
        });
        actionField.updateDisplayType({ displayType: serverWidget.FieldDisplayType.HIDDEN });
        actionField.defaultValue = 'run';

        form.addSubmitButton({ label: 'Run Report' });

        if (params[F.AS_OF_DATE]) {
            form.addFieldGroup({ id: 'custpage_cbs_grp_report', label: 'Balance Sheet' });
            var htmlField = form.addField({
                id: F.REPORT_HTML,
                type: serverWidget.FieldType.INLINEHTML,
                label: 'Report',
                container: 'custpage_cbs_grp_report'
            });
            htmlField.defaultValue = buildReportHtml(params);
        }

        context.response.writePage(form);
    }

    return { onRequest: onRequest };
});
