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

    function buildBalanceSheetHtml(report, showVariance) {
        var dateLabels = report.dates.map(fmtDateLabel);
        var colCount = dateLabels.length;
        var showVarianceCols = showVariance && colCount === 2;

        var html = [];
        html.push('<style>');
        html.push('.cbs-wrap{font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#333;max-width:900px;}');
        html.push('.cbs-table{border-collapse:collapse;width:100%;}');
        html.push('.cbs-table th{border-bottom:2px solid #444;padding:4px 8px;text-align:right;}');
        html.push('.cbs-table th:first-child, .cbs-table td:first-child{text-align:left;}');
        html.push('.cbs-table td{padding:2px 8px;text-align:right;white-space:nowrap;}');
        html.push('.cbs-header td{font-weight:bold;background:#f2f2f2;padding-top:10px;}');
        html.push('.cbs-group td{font-weight:bold;font-style:italic;}');
        html.push('.cbs-subtotal td{border-top:1px solid #999;font-weight:bold;}');
        html.push('.cbs-total td{border-top:2px double #333;border-bottom:3px double #333;font-weight:bold;}');
        html.push('.cbs-indent-1{padding-left:20px !important;}');
        html.push('.cbs-indent-2{padding-left:36px !important;}');
        html.push('.cbs-indent-3{padding-left:52px !important;}');
        html.push('.cbs-indent-4{padding-left:68px !important;}');
        html.push('.cbs-neg{color:#b00020;}');
        html.push('.cbs-warn{color:#b00020;font-weight:bold;}');
        html.push('</style>');

        html.push('<div class="cbs-wrap"><table class="cbs-table"><thead><tr><th>Account</th>');
        dateLabels.forEach(function (l) { html.push('<th>As of ' + l + '</th>'); });
        if (showVarianceCols) html.push('<th>Variance $</th><th>Variance %</th>');
        html.push('</tr></thead><tbody>');

        report.rows.forEach(function (row) {
            html.push('<tr class="cbs-' + row.type + '">');
            var indentClass = row.indent ? 'cbs-indent-' + Math.min(row.indent, 4) : '';
            html.push('<td class="' + indentClass + '">' + escapeHtml(row.label) + '</td>');

            row.values.forEach(function (v) {
                html.push('<td class="' + (v < 0 ? 'cbs-neg' : '') + '">' + fmtCurrency(v) + '</td>');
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
        buildCsv: buildCsv,
        escapeHtml: escapeHtml
    };
});
