# syntax=docker/dockerfile:1
FROM joomla:3.10.12-php8.0-apache

# Only these client IPs/CIDRs may open /installation (space-separated).
# Default = private ranges only (localhost + Docker's bridge networks), so nobody on the
# internet can reach the installer. On AWS set it to your own IP, e.g. "203.0.113.7".
ENV INSTALLATION_ALLOWED_IPS="127.0.0.1 172.16.0.0/12 192.168.0.0/16 174.112.57.199"

# Lives in Apache's config (not .htaccess) so Joomla updates, which replace .htaccess /
# htaccess.txt / installation/, can't remove it.
COPY <<'EOF' /etc/apache2/conf-available/joomla-installation.conf
# The base image's remoteip.conf already replaces the client IP with X-Forwarded-For
# when the request comes from a private address (e.g. the AWS ALB), so this rule
# matches the visitor's real IP on AWS.
<LocationMatch "^/installation(/|$)">
    Require ip ${INSTALLATION_ALLOWED_IPS}
</LocationMatch>
EOF
RUN a2enconf joomla-installation

# Custom extensions allow-listed in .dockerignore.
#  - Into /usr/src/joomla: the entrypoint copies that into an empty /var/www/html on
#    first start, so a fresh site gets core + custom code together.
#  - Into /usr/src/custom: with JOOMLA_OVERLAY_CUSTOM=1 (set on AWS) they are copied over
#    /var/www/html on EVERY start, so a deploy updates custom code on the persistent EFS
#    volume. Core files and extensions installed via the admin panel are left alone.
#    Not set locally, where ./app is bind-mounted and you edit the files directly.
COPY . /usr/src/joomla/
COPY --chown=www-data:www-data . /usr/src/custom/

# Name must start with "apache2": the official /entrypoint.sh only copies Joomla and
# creates the database when the command matches apache2*. It then execs this script.
COPY --chmod=755 <<'EOF' /usr/local/bin/apache2-custom
#!/bin/sh
set -e
if [ "${JOOMLA_OVERLAY_CUSTOM:-0}" = "1" ] && [ -n "$(ls -A /usr/src/custom)" ]; then
    echo >&2 "Overlaying custom extensions from /usr/src/custom onto /var/www/html"
    cp -a /usr/src/custom/. /var/www/html/   # owned by www-data, preserved by -a
fi
exec apache2-foreground "$@"
EOF
CMD ["apache2-custom"]
