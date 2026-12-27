FROM joomla:3.10.12-php8.0-apache

# Custom extensions allow-listed in .dockerignore. The entrypoint copies
# /usr/src/joomla into /var/www/html on first start, so they ship with core.
COPY . /usr/src/joomla/
