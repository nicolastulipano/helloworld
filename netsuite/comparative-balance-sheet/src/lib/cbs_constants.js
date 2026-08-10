/**
 * Comparative Balance Sheet - shared constants.
 *
 * @NApiVersion 2.1
 * @NModuleScope SameAccount
 */
define([], function () {

    var FIELDS = {
        SUBSIDIARY: 'custpage_cbs_subsidiary',
        AS_OF_DATE: 'custpage_cbs_asofdate',
        COMPARE_ENABLED: 'custpage_cbs_compare',
        COMPARE_DATE: 'custpage_cbs_compare_date',
        SHOW_VARIANCE: 'custpage_cbs_show_variance',
        INCLUDE_ZERO: 'custpage_cbs_incl_zero',
        ACTION: 'custpage_cbs_action',
        REPORT_HTML: 'custpage_cbs_report_html'
    };

    // ⚠️ Placeholder verification required — NetSuite account.accttype internal IDs.
    // Confirm this list against Setup > Accounting > Chart of Accounts (Account record,
    // "Type" field) or the Records Browser for your account before relying on it. Accounts
    // with a type not listed here (e.g. Statistical, NonPosting) are intentionally excluded
    // from the balance sheet.
    var ACCOUNT_TYPES = {
        ASSET: ['Bank', 'AcctRec', 'OthCurrAsset', 'FixedAsset', 'OthAsset', 'UnbilledRecv', 'DeferExpense'],
        LIABILITY_CURRENT: ['AcctPay', 'CredCard', 'OthCurrLiab', 'DeferRevenue'],
        LIABILITY_LONGTERM: ['LongTermLiab'],
        EQUITY: ['Equity'],
        INCOME_STATEMENT: ['Income', 'OthIncome', 'COGS', 'Expense', 'OthExpense']
    };

    // Section grouping mirrors the layout of NetSuite's native standard Balance Sheet.
    var SECTIONS = [
        { key: 'currentAssets', label: 'Current Assets', types: ['Bank', 'AcctRec', 'OthCurrAsset', 'UnbilledRecv', 'DeferExpense'], group: 'ASSET' },
        { key: 'fixedAssets', label: 'Fixed Assets', types: ['FixedAsset'], group: 'ASSET' },
        { key: 'otherAssets', label: 'Other Assets', types: ['OthAsset'], group: 'ASSET' },
        { key: 'currentLiabilities', label: 'Current Liabilities', types: ['AcctPay', 'CredCard', 'OthCurrLiab', 'DeferRevenue'], group: 'LIABILITY' },
        { key: 'longTermLiabilities', label: 'Long-Term Liabilities', types: ['LongTermLiab'], group: 'LIABILITY' },
        { key: 'equity', label: 'Equity', types: ['Equity'], group: 'EQUITY' }
    ];

    // ⚠️ Verify in Setup > Accounting > Accounting Books. "1" is the primary book by
    // NetSuite convention but is not guaranteed in every account.
    var PRIMARY_ACCOUNTING_BOOK_ID = 1;

    return {
        FIELDS: FIELDS,
        ACCOUNT_TYPES: ACCOUNT_TYPES,
        SECTIONS: SECTIONS,
        PRIMARY_ACCOUNTING_BOOK_ID: PRIMARY_ACCOUNTING_BOOK_ID
    };
});
