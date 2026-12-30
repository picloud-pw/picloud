# PiCloud

## PostgreSQL backups to Google Cloud Storage

The application collects static files into `STATIC_ROOT`; in production they are shared with Nginx through a Docker named volume and served from `/static/`. Uploaded media is stored in a Google Cloud Storage bucket and remains available through the existing `/media/` URL prefix: Nginx proxies those requests to the bucket. Locally, when `GCP_MEDIA_BUCKET` is unset, Django stores media under `MEDIA_ROOT` and serves it in debug mode. WhiteNoise is not used: Django serves development static files, while production Nginx serves collected static files.

Ofelia runs `deploy/gcp_backup.py` inside the running `picloud` container every Monday at 05:00, according to the Ofelia container's timezone. The script creates a PostgreSQL custom-format dump, validates it with `pg_restore --list`, and uploads it to a private GCS bucket under a unique name. It backs up one database only; it does not include PostgreSQL global roles, static files, or media files.

### Configure Google Cloud

1. Enable the **Cloud Storage API** and create a dedicated bucket for database backups. Enable uniform bucket-level access and public access prevention.
2. Create a media bucket with uniform bucket-level access and public access prevention disabled. Grant `roles/storage.objectUser` to the application service account and `roles/storage.objectViewer` to `allUsers`, since media is publicly served through the existing `/media/` URLs.
3. Use a service account for the application and backup job. Grant it `roles/storage.objectUser` on the media bucket and `roles/storage.objectCreator` on the private backup bucket. The backup script creates uniquely named objects and does not need permission to read or delete backups.
4. Create a JSON key for that service account and set it in `GCP_SERVICE_ACCOUNT_JSON`; the backup script requires the key, while the application can alternatively use Application Default Credentials. Workload Identity Federation is not implemented by the backup script. Store keys securely and rotate or revoke them if compromised.
5. Configure a bucket lifecycle rule if old backup objects should expire automatically.

### Configure and deploy with Portainer

1. Set the Portainer Stack variables `POSTGRES_USER`, `POSTGRES_PASSWORD`, and `GCP_MEDIA_BUCKET`; the bucket variable is passed to both Django and Nginx from this single source. In the `stack.env` file loaded by the application, set:
    - `GCP_BACKUP_BUCKET` to the backup bucket name.
    - `GCP_SERVICE_ACCOUNT_JSON` to the complete service-account JSON value.
    - `POSTGRESQL_NAME`, `POSTGRESQL_USER`, `POSTGRESQL_PASSWORD`, `POSTGRESQL_HOST`, and `POSTGRESQL_PORT` to the application's database connection settings. These must match the PostgreSQL container; the usual host and port for this Stack are `picloud-postgres` and `5432`.
    - The other environment variables already required by the Django application.

   Make `stack.env` available to the Portainer deployment, but do not commit it or put the key in the application image. The JSON key is available to processes in the application container and to Docker/Portainer administrators, so restrict access to both.

2. Before deploying, migrate existing media objects while preserving their relative paths. For example, sync the current host media directory to the bucket with `gcloud storage rsync --recursive /home/zavodov/picloud/media gs://$GCP_MEDIA_BUCKET`; pause uploads during the final sync so no files are missed. Then ensure the external Docker network `traefik_proxy` and the PostgreSQL data directory referenced in `deploy/portainer.yml` are present. The Stack creates a named volume for static files; the application populates it through `collectstatic` at startup. A second named volume shares `/app/deploy/nginx` from the PiCloud image with Nginx's template directory.
3. Build and publish the application image containing `deploy/gcp_backup.py`, `deploy/nginx/default.conf.template`, and the PostgreSQL client utilities installed by the `Dockerfile`. Whenever the Nginx config changes, publish an updated application image and recreate the `picloud-nginx-shared` volume so Docker copies the new config from the image; named volumes do not update their contents when an image is replaced. No separate Nginx image build or config-copy service is needed. `cronjobs` runs Ofelia and requires access to `/var/run/docker.sock` for `job-exec`; access to this socket is highly privileged, even when mounted with `:ro`.
4. For a manual backup, run:

   ```sh
   docker exec picloud python /app/deploy/gcp_backup.py
   ```

   On success, the script prints the uploaded `gs://<backup-bucket>/<object>` path. A dump, validation, or upload error causes a non-zero exit status.

### Deployment checks and recovery

- The PiCloud and Nginx containers share the `deploy/nginx` directory through a Docker named volume. Nginx serves `/static/` from the shared static volume and proxies `/media/` to the configured public GCS bucket.
- A PostgreSQL custom-format dump contains one database, not cluster-wide roles or tablespaces. Recreate required roles separately when restoring. Periodically test a restore into a separate database; the backup service account's `Storage Object Creator` role intentionally cannot download dumps, so use an authorized restore identity.
- The GCS service-account key in `stack.env` is exposed to the application container and Docker/Portainer administrators. Keep it out of source control and restrict access to the Stack configuration. The Docker socket required by Ofelia also grants broad Docker control and should be available only to trusted administrators.

Run Django's interactive shell in the application container with `docker exec -it picloud ./manage.py shell`.
