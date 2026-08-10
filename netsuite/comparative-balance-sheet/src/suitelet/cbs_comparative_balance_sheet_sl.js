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
    'N/log',
    '../lib/cbs_constants',
    '../lib/cbs_data',
    '../lib/cbs_render'
], function (serverWidget, format, runtime, log, constants, bsData, bsRender) {

    var F = constants.FIELDS;

    function onRequest(context) {
        try {
            var params = context.request.parameters;

            if (params[F.ACTION] === 'csv') {
                serveCsv(params);
                return;
            }

            renderForm(context, params);
        } catch (e) {
            log.error({ title: 'CBS Suitelet error', details: e });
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
        var tableHtml = bsRender.buildBalanceSheetHtml(report, showVariance);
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
