#!/usr/bin/env bash
# Store the Resend API key in Secret Manager; only sa-core may read it.
# Input: RESEND_API_KEY in the environment (never passed as an argument, never printed).
# Free tier = 6 active versions: when rotating, DESTROY the old version
#   (gcloud secrets versions destroy <N> --secret=resend-api-key).
set -euo pipefail
source "$(dirname "$0")/common.sh"

SECRET="resend-api-key"
: "${RESEND_API_KEY:?RESEND_API_KEY}"

gcloud secrets describe "${SECRET}" >/dev/null 2>&1 \
  || gcloud secrets create "${SECRET}" --replication-policy=user-managed --locations="${REGION}"

printf '%s' "${RESEND_API_KEY}" | gcloud secrets versions add "${SECRET}" --data-file=-

gcloud secrets add-iam-policy-binding "${SECRET}" \
  --member="serviceAccount:${SA_CORE}" --role=roles/secretmanager.secretAccessor >/dev/null
