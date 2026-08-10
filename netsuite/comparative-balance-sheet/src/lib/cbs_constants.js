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
        REPORT_HTML: 'custpage_cbs_report_html',
        DETAIL_ACCOUNT: 'custpage_cbs_detail_account',
        DETAIL_DATE: 'custpage_cbs_detail_date'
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

    // Maximum posting transactions returned per account by the drill-down detail
    // query. Balances are cumulative since inception, so a long-lived account can
    // have thousands of postings — this caps the fetch to the most recent N rather
    // than pulling full history. Increase with caution (governance + fragment size).
    var DETAIL_ROW_LIMIT = 200;

    // ⚠️ Placeholder verification required — maps NetSuite's SuiteQL
    // transaction.type codes to the SuiteScript N/record type id that
    // url.resolveRecord() needs to build a link to that transaction. This list
    // covers the transaction types most likely to post directly to a Balance
    // Sheet account; it is not exhaustive. A type missing from this map renders
    // as plain text (no link) rather than risking a broken URL — extend this
    // table for any transaction type used in your account that shows up
    // unlinked in the drill-down.
    var TRAN_TYPE_TO_RECORD_TYPE = {
        CustInvc: 'invoice',
        CustCred: 'creditmemo',
        CustPymt: 'customerpayment',
        CustDep: 'customerdeposit',
        DepAppl: 'depositapplication',
        Deposit: 'deposit',
        CashSale: 'cashsale',
        CashRfnd: 'cashrefund',
        VendBill: 'vendorbill',
        VendCred: 'vendorcredit',
        VendPymt: 'vendorpayment',
        VendPrep: 'vendorprepayment',
        Journal: 'journalentry',
        IntercoJournal: 'intercompanyjournalentry',
        AdvIntercoJournal: 'advintercompanyjournalentry',
        Check: 'check',
        CardChrg: 'creditcardcharge',
        CardRfnd: 'creditcardrefund',
        Transfer: 'inventorytransfer',
        InvAdjst: 'inventoryadjustment',
        ExpRept: 'expensereport',
        StatJournal: 'statisticaljournalentry',
        PurchOrd: 'purchaseorder',
        SalesOrd: 'salesorder',
        ItemRcpt: 'itemreceipt',
        ItemShip: 'itemfulfillment',
        ReturnAuth: 'returnauthorization',
        VendRtnAuth: 'vendorreturnauthorization'
    };

    return {
        FIELDS: FIELDS,
        ACCOUNT_TYPES: ACCOUNT_TYPES,
        SECTIONS: SECTIONS,
        PRIMARY_ACCOUNTING_BOOK_ID: PRIMARY_ACCOUNTING_BOOK_ID,
        DETAIL_ROW_LIMIT: DETAIL_ROW_LIMIT,
        TRAN_TYPE_TO_RECORD_TYPE: TRAN_TYPE_TO_RECORD_TYPE
    };
});
