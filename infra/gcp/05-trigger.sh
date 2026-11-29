#!/usr/bin/env bash
# Cloud Build trigger for one service: push to main -> the pipeline of that service
# (infra/cloudbuild/service.yaml for core-service, infra/cloudbuild/<service>.yaml for the others).
# Needs the GitHub repository connected to Cloud Build first (manual, in the console).
# core-service only. Env: CLOUDINARY_CLOUD_NAME and CLOUDINARY_API_KEY (not secret, but not committed either),
# NEON_PROJECT_ID and NEON_AUTH_BRANCH_ID (Neon Console, production branch).
# Usage: 05-trigger.sh <service> <runtime-sa-name> <connection-repo-resource>
#   e.g. 05-trigger.sh core-service sa-core \
#        projects/onemore-prod/locations/europe-west1/connections/github/repositories/crazysparrow69-onemore-be
#        05-trigger.sh nutrition-service sa-nutrition <the same repository resource>
set -euo pipefail
source "$(dirname "$0")/common.sh"

SERVICE="${1:?service}"
RUNTIME_SA="${2:?runtime sa name}"
REPO_RESOURCE="${3:?repository resource}"

SUBSTITUTIONS="_SERVICE=${SERVICE},_RUNTIME_SA=${RUNTIME_SA}"
BUILD_CONFIG="infra/cloudbuild/${SERVICE}.yaml"
if [ "${SERVICE}" = "core-service" ]; then
  CLOUD_NAME="${CLOUDINARY_CLOUD_NAME:?CLOUDINARY_CLOUD_NAME}"
  API_KEY="${CLOUDINARY_API_KEY:?CLOUDINARY_API_KEY}"
  NEON_PROJECT="${NEON_PROJECT_ID:?NEON_PROJECT_ID}"
  NEON_BRANCH="${NEON_AUTH_BRANCH_ID:?NEON_AUTH_BRANCH_ID}"
  SUBSTITUTIONS="${SUBSTITUTIONS},_CLOUDINARY_CLOUD_NAME=${CLOUD_NAME},_CLOUDINARY_API_KEY=${API_KEY}"
  SUBSTITUTIONS="${SUBSTITUTIONS},_NEON_PROJECT_ID=${NEON_PROJECT},_NEON_AUTH_BRANCH_ID=${NEON_BRANCH}"
  BUILD_CONFIG="infra/cloudbuild/service.yaml"
fi

# Rebuild only when the service, its shared packages, the lockfile or the pipeline change.
INCLUDED="apps/${SERVICE}/**,pnpm-lock.yaml,package.json,pnpm-workspace.yaml,${BUILD_CONFIG}"
# When packages/* appear, add packages/<pkg>/** here for every package the service uses.

gcloud builds triggers delete "deploy-${SERVICE}" --region="${REGION}" --quiet >/dev/null 2>&1 || true
gcloud builds triggers create github \
  --name="deploy-${SERVICE}" \
  --region="${REGION}" \
  --repository="${REPO_RESOURCE}" \
  --branch-pattern='^main$' \
  --build-config="${BUILD_CONFIG}" \
  --included-files="${INCLUDED}" \
  --service-account="projects/${PROJECT_ID}/serviceAccounts/${SA_BUILD}" \
  --substitutions="${SUBSTITUTIONS}"
