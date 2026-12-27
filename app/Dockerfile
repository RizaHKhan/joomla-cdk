FROM dwchiang/nginx-php-fpm:latest

ARG PHP_EXTENSIONS="pdo_mysql bcmath"
RUN docker-php-ext-install ${PHP_EXTENSIONS}

COPY src /var/www/html
COPY nginx /etc/nginx/conf.d/
