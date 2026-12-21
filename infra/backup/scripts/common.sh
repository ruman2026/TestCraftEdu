# Shared by dump.sh and restore-check.sh. The bucket and its credentials come from the WAL-G settings
# (walg.env), so no secret is written twice (PRD M.9). Sets rclone's "r2" remote from the environment.
: "${WALG_S3_PREFIX:?}" "${AWS_ENDPOINT:?}" "${AWS_ACCESS_KEY_ID:?}" "${AWS_SECRET_ACCESS_KEY:?}"
BUCKET=${WALG_S3_PREFIX#s3://}
BUCKET=${BUCKET%%/*}
export RCLONE_CONFIG_R2_TYPE=s3
export RCLONE_CONFIG_R2_PROVIDER="${BACKUP_S3_PROVIDER:-Cloudflare}"
export RCLONE_CONFIG_R2_ENDPOINT="$AWS_ENDPOINT"
export RCLONE_CONFIG_R2_REGION="${AWS_REGION:-auto}"
export RCLONE_CONFIG_R2_ACCESS_KEY_ID="$AWS_ACCESS_KEY_ID"
export RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="$AWS_SECRET_ACCESS_KEY"
export RCLONE_CONFIG_R2_FORCE_PATH_STYLE=true
# Configured entirely by the variables above; no config file.
export RCLONE_CONFIG=/dev/null
# The token may not create or list buckets (R2 answers 403 to rclone's default check).
export RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true
