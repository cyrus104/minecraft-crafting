FROM nginx:alpine

# Remove default nginx config
RUN rm /etc/nginx/conf.d/default.conf

# Add our SPA-friendly config
COPY nginx.conf /etc/nginx/conf.d/default.conf

# The build output is mounted as a volume at runtime
# so we don't COPY it — just set the working directory
WORKDIR /usr/share/nginx/html

EXPOSE 80
