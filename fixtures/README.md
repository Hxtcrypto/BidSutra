# Synthetic tender fixture

`synthetic-msme-tender.pdf` is a deliberately fictional, two-page test file. It is not issued by a real authority and must never be used as a bid document.

It includes Udyam registration, turnover, EMD, delivery period, submission deadline, ISO 9001, past-performance and manufacturer-authorisation clauses. Use it to smoke-test PDF upload and page references in BidSutra.

The fixture is included in `npm test` through `scripts/check-sample-pdf.mjs`, which verifies the PDF signature, page count, synthetic disclaimer and expected clause text. This integrity check does not replace a browser upload test against the live hosted app.
