# syntax=docker/dockerfile:1
FROM joomla:4.4.14-php8.2-apache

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

RUN apt-get update \
 && apt-get install -y --no-install-recommends rsync \
 && rm -rf /var/lib/apt/lists/*

# Custom extensions allow-listed in .dockerignore.
#  - Into /usr/src/joomla: the entrypoint copies that into an empty /var/www/html on
#    first start, so a fresh site gets core + custom code together.
#  - Into /usr/src/custom: with JOOMLA_SYNC_CUSTOM=1 (set on AWS) each extension folder is
#    mirrored onto /var/www/html on EVERY start (rsync --delete), so a deploy adds, updates
#    AND deletes files to match the repo. Core files and extensions installed via the admin
#    panel are never touched. Not set locally, where ./app is bind-mounted.
COPY . /usr/src/joomla/
COPY --chown=www-data:www-data . /usr/src/custom/

# Name must start with "apache2": the official /entrypoint.sh only copies Joomla and
# creates the database when the command matches apache2*. It then execs this script.
COPY --chmod=755 <<'EOF' /usr/local/bin/apache2-custom
#!/bin/bash
set -euo pipefail
shopt -s nullglob

SRC=/usr/src/custom
DST=/var/www/html
STATE="$DST/tmp/.deployed-custom-extensions"   # what the previous deploy synced

if [ "${JOOMLA_SYNC_CUSTOM:-0}" = "1" ]; then
    cd "$SRC"
    # Each match is one extension folder (same places as app/.gitignore allows).
    extensions=()
    for dir in components/*/ modules/*/ templates/*/ plugins/*/*/ media/*/ \
               administrator/components/*/ administrator/modules/*/ administrator/templates/*/; do
        extensions+=("${dir%/}")
    done

    for ext in "${extensions[@]}"; do
        echo >&2 "sync-custom: $ext"
        mkdir -p "$DST/$ext"
        # Files are replaced one at a time (no empty-folder window for other tasks
        # sharing the EFS); files no longer in the repo are deleted.
        rsync -a --delete "$SRC/$ext/" "$DST/$ext/"
    done

    # Whole extensions removed from the repo: files are deleted too, but Joomla still has
    # them registered in the database, so uninstall them in the admin as well.
    if [ -f "$STATE" ]; then
        while IFS= read -r old; do
            [ -n "$old" ] || continue
            if ! printf '%s\n' "${extensions[@]}" | grep -qxF "$old"; then
                echo >&2 "sync-custom: REMOVED $old (no longer in the repo) - uninstall it in the admin if it was registered"
                rm -rf "${DST:?}/$old"
            fi
        done < "$STATE"
    fi
    printf '%s\n' "${extensions[@]}" > "$STATE"
    chown www-data:www-data "$STATE"
fi

exec apache2-foreground "$@"
EOF
CMD ["apache2-custom"]
