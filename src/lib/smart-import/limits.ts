/** Whole smart-import multipart request. Ten 20 MB files fit under this cap. */
export const SMART_IMPORT_MAX_REQUEST_BYTES = 210 * 1024 * 1024;
export const SMART_IMPORT_TOO_LARGE = "This upload is too large. The request must be 210 MB or smaller.";
