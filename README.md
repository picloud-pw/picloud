# PiCloud

## PostgreSQL backups to Google Cloud Storage

The application collects static files into `STATIC_ROOT`. In production, the application and Nginx containers share host-mounted static and media directories; media remains local and is not included in the database backup. The Portainer stack routes `/static` and `/media` requests to Nginx.

Ofelia runs `jobs/gcp_backup.py` inside the running `picloud` container every Monday at 05:00, according to the Ofelia container's timezone. The script creates a PostgreSQL custom-format dump, validates it with `pg_restore --list`, and uploads it to a private GCS bucket under a unique name. It backs up one database only; it does not include PostgreSQL global roles, static files, or media files.

### Configure Google Cloud

1. Enable the **Cloud Storage API** and create a dedicated bucket for database backups. Enable uniform bucket-level access and public access prevention.
2. Create a service account and grant it only **Storage Object Creator** (`roles/storage.objectCreator`) on that bucket. The backup script creates uniquely named objects and does not need permission to read or delete them.
3. Create a JSON key for the service account. The current backup script expects this JSON key in `GCP_SERVICE_ACCOUNT_JSON`; Workload Identity Federation is not implemented by the current script. Store the key securely and rotate or revoke it if compromised.
4. Configure a bucket lifecycle rule if old backup objects should expire automatically.

### Configure and deploy with Portainer

1. Set the Portainer Stack variables `POSTGRES_USER` and `POSTGRES_PASSWORD`; `portainer.yml` passes these to the PostgreSQL container. In the `stack.env` file loaded by the application, set:
   - `GCP_BACKUP_BUCKET` to the backup bucket name.
   - `GCP_SERVICE_ACCOUNT_JSON` to the complete service-account JSON value.
   - `POSTGRESQL_NAME`, `POSTGRESQL_USER`, `POSTGRESQL_PASSWORD`, `POSTGRESQL_HOST`, and `POSTGRESQL_PORT` to the application's database connection settings. These must match the PostgreSQL container; the usual host and port for this Stack are `picloud-postgres` and `5432`.
   - The other environment variables already required by the Django application.

   Make `stack.env` available to the Portainer deployment, but do not commit it or put the key in the application image. The JSON key is available to processes in the application container and to Docker/Portainer administrators, so restrict access to both.

2. Before deploying, ensure the external Docker network `traefik_proxy` exists and the host paths referenced in `portainer.yml` are present. These include the PostgreSQL data directory, the static and media directories, and `/home/zavodov/picloud/nginx/nginx.conf`.
3. Build and publish an application image that contains `jobs/gcp_backup.py` and the PostgreSQL client utilities installed by the `Dockerfile`, then deploy/update the Stack. `cronjobs` runs Ofelia and requires access to `/var/run/docker.sock` for `job-exec`; access to this socket is highly privileged, even when mounted with `:ro`.
4. For a manual backup, run:

   ```sh
   docker exec picloud python /app/jobs/gcp_backup.py
   ```

   On success, the script prints the uploaded `gs://<backup-bucket>/<object>` path. A dump, validation, or upload error causes a non-zero exit status.

### Deployment checks and recovery

- The checked-in `data/nginx/nginx.conf` serves `/static/` from the shared static directory, but does not define a `/media/` location. The Portainer Stack mounts a separate host Nginx configuration at `/home/zavodov/picloud/nginx/nginx.conf` and routes both prefixes to Nginx. Verify that this production configuration serves `/media/` from the shared media directory; the repository's Nginx file alone does not confirm that production media is served.
- A PostgreSQL custom-format dump contains one database, not cluster-wide roles or tablespaces. Recreate required roles separately when restoring. Periodically test a restore into a separate database; the backup service account's `Storage Object Creator` role intentionally cannot download dumps, so use an authorized restore identity.
- The GCS service-account key in `stack.env` is exposed to the application container and Docker/Portainer administrators. Keep it out of source control and restrict access to the Stack configuration. The Docker socket required by Ofelia also grants broad Docker control and should be available only to trusted administrators.

Run Django's interactive shell in the application container with `docker exec -it picloud ./manage.py shell`.
