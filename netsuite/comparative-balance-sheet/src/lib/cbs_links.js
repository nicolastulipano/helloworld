/**
 * Comparative Balance Sheet - transaction link builder.
 *
 * Wraps N/url.resolveRecord() so drill-down rows can link back to the actual
 * transaction record, using the best-effort transaction.type -> record type
 * mapping in cbs_constants.js.
 *
 * @NApiVersion 2.1
 * @NModuleScope SameAccount
 */
define(['N/url', './cbs_constants'], function (url, constants) {

    /**
     * Returns a view URL for the given transaction, or null if the transaction
     * type isn't in TRAN_TYPE_TO_RECORD_TYPE (caller should render plain text
     * instead of a broken/guessed link in that case).
     */
    function buildTransactionUrl(tranType, tranId) {
        var recordType = constants.TRAN_TYPE_TO_RECORD_TYPE[tranType];
        if (!recordType || !tranId) return null;
        try {
            return url.resolveRecord({ recordType: recordType, recordId: tranId, isEditMode: false });
        } catch (e) {
            return null;
        }
    }

    return { buildTransactionUrl: buildTransactionUrl };
});
