FROM dwchiang/nginx-php-fpm:latest

ARG PHP_EXTENSIONS="pdo_mysql bcmath"
RUN docker-php-ext-install ${PHP_EXTENSIONS}

COPY app /var/www/html
COPY server /etc/nginx/conf.d/
