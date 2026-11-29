#!/usr/bin/env bash
# Store the Neon API key in Secret Manager; only sa-core may read it.
# It deletes the sign-in account of a user, so use a key scoped to this one project.
# Input: NEON_API_KEY in the environment (never passed as an argument, never printed).
# Free tier = 6 active versions: when rotating, DESTROY the old version
#   (gcloud secrets versions destroy <N> --secret=neon-api-key).
set -euo pipefail
source "$(dirname "$0")/common.sh"

SECRET="neon-api-key"
: "${NEON_API_KEY:?NEON_API_KEY}"

gcloud secrets describe "${SECRET}" >/dev/null 2>&1 \
  || gcloud secrets create "${SECRET}" --replication-policy=user-managed --locations="${REGION}"

printf '%s' "${NEON_API_KEY}" | gcloud secrets versions add "${SECRET}" --data-file=-

gcloud secrets add-iam-policy-binding "${SECRET}" \
  --member="serviceAccount:${SA_CORE}" --role=roles/secretmanager.secretAccessor >/dev/null
