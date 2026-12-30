#!/bin/sh
set -e

echo "*** Collecting static"
./manage.py collectstatic --noinput

exec "$@"