import json
import os
import subprocess
import sys
import tempfile
import uuid
from datetime import datetime, timezone
from pathlib import Path


def backup_database(database, bucket_name):
    if not bucket_name:
        raise RuntimeError("GCP_BACKUP_BUCKET must be set")
    service_account_json = os.environ.get("GCP_SERVICE_ACCOUNT_JSON")
    if not service_account_json:
        raise RuntimeError("GCP_SERVICE_ACCOUNT_JSON must contain the service account JSON")
    required_database_fields = ("NAME", "HOST", "PORT", "USER")
    if any(not database.get(field) for field in required_database_fields):
        raise RuntimeError("The default PostgreSQL connection is not fully configured")

    from google.cloud import storage
    from google.oauth2 import service_account

    try:
        credentials_info = json.loads(service_account_json)
        credentials = service_account.Credentials.from_service_account_info(credentials_info)
    except (json.JSONDecodeError, ValueError) as exc:
        raise RuntimeError("GCP_SERVICE_ACCOUNT_JSON must contain a valid service account JSON") from exc

    command_environment = os.environ.copy()
    if database.get("PASSWORD") is not None:
        command_environment["PGPASSWORD"] = str(database["PASSWORD"])

    with tempfile.TemporaryDirectory(prefix="picloud-backup-") as temp_dir:
        dump_path = Path(temp_dir) / "database.dump"
        subprocess.run(
            [
                "pg_dump",
                "--no-password",
                "--format=custom",
                f"--host={database['HOST']}",
                f"--port={database['PORT']}",
                f"--username={database['USER']}",
                f"--file={dump_path}",
                database["NAME"],
            ],
            check=True,
            env=command_environment,
        )
        subprocess.run(
            ["pg_restore", "--list", str(dump_path)],
            check=True,
            stdout=subprocess.DEVNULL,
        )

        timestamp = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H-%M-%SZ")
        object_name = f"picloud-db-{timestamp}-{uuid.uuid4().hex}.dump"

        storage.Client(
            project=credentials.project_id,
            credentials=credentials,
        ).bucket(bucket_name).blob(object_name).upload_from_filename(
            str(dump_path), if_generation_match=0
        )

    print(f"Backup uploaded to gs://{bucket_name}/{object_name}")


def main():
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "picloud.settings")

    import django
    django.setup()

    from django.conf import settings

    database = settings.DATABASES["default"]
    if database["ENGINE"] not in (
        "django.db.backends.postgresql",
        "django.db.backends.postgresql_psycopg2",
    ):
        raise RuntimeError("The backup job requires a PostgreSQL database")

    backup_database(database, os.environ.get("GCP_BACKUP_BUCKET"))


if __name__ == "__main__":
    main()
