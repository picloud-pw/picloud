#!/bin/sh
set -e

echo "*** Collecting static"
./manage.py collectstatic --noinput

# There will be an attempt of DB migration during each start of a container.
echo "*** Running migration"
./manage.py migrate --noinput
echo "*** Migration finished"

exec "$@"