#!/usr/bin/env bash
set -euo pipefail

action=$1
root=$2
route=$3
ip=$4
certbot=$5
existing_name=$6
[[ $root =~ ^/opt/[a-z0-9-]+$ && $route =~ ^/[a-z0-9-]+/$ ]]
[[ $ip =~ ^[0-9.]+$ && $certbot =~ ^/opt/[a-z0-9-]+/bin/certbot$ ]]
[[ $existing_name =~ ^[a-z0-9.-]+$ && $existing_name != "$ip" ]]

project=$(basename "$root")
[[ $route == "/$project/" ]]
tls="$root/tls"
lineage="$tls/acme/live/$project-ip"
webroot="$tls/webroot"
renewal="$project-tls-renew"
tls_config="/etc/nginx/conf.d/$project-tls.conf"
acme_config="/etc/nginx/public-apps.d/$project-acme.conf"

install -d -m 0755 "$tls"
exec 9>"$root/.deploy.lock"
flock -x 9

run_certbot() {
    "$certbot" --config "$tls/certbot.ini" --config-dir "$tls/acme" \
        --work-dir "$tls/work" --logs-dir "$tls/logs" --non-interactive "$@"
}

validate_ip_certificate() {
    openssl verify -purpose sslserver -verify_ip "$ip" \
        -untrusted "$lineage/chain.pem" "$lineage/cert.pem" >/dev/null
    openssl x509 -in "$lineage/cert.pem" -checkend 86400 -noout >/dev/null
}

served_certificate() {
    timeout 8 openssl s_client -connect 127.0.0.1:443 "$@" </dev/null 2>/dev/null |
        openssl x509 -noout -fingerprint -sha256
}

wait_for_ip_certificate() {
    local expected
    expected=$(openssl x509 -in "$lineage/cert.pem" -noout -fingerprint -sha256)
    for attempt in {1..5}; do
        if [[ $(served_certificate -noservername) == "$expected" ]]; then return 0; fi
        sleep 1
    done
    return 1
}

if [[ $action == renew ]]; then
    run_certbot renew --cert-name "$project-ip" --required-profile shortlived --no-random-sleep-on-renew --quiet
    validate_ip_certificate
    expected=$(openssl x509 -in "$lineage/cert.pem" -noout -fingerprint -sha256)
    if [[ $(served_certificate -noservername) != "$expected" ]]; then
        nginx -t
        systemctl reload nginx
        wait_for_ip_certificate
    fi
    exit
fi
[[ $action == bootstrap ]]
[[ -x $certbot && -f "$root/current/release.json" ]]
nginx -t
before=$(served_certificate -servername "$existing_name")
install -d -m 0755 "$webroot/.well-known/acme-challenge"
install -d -m 0700 "$tls/acme" "$tls/work" "$tls/logs"
if [[ ! -e "$tls/certbot.ini" ]]; then install -m 0600 /dev/null "$tls/certbot.ini"; fi

scratch=$(mktemp -d "$tls/setup.XXXXXXXX")
created=()
created_source=()
created_inode=()
added_nginx=false
added_timer=false

install_config() {
    local source=$1 destination=$2 mode=$3 temporary identity
    if [[ -e $destination || -L $destination ]]; then
        if [[ ! -L $destination ]] && cmp -s "$source" "$destination"; then return; fi
        printf 'Conflicting configuration: %s\n' "$destination" >&2
        return 1
    fi
    temporary=$(mktemp "$destination.XXXXXXXX.pending")
    if ! install -m "$mode" "$source" "$temporary"; then
        rm -- "$temporary"
        return 1
    fi
    identity=$(stat -c '%d:%i' "$temporary")
    if ! ln -T -- "$temporary" "$destination"; then
        rm -- "$temporary"
        return 1
    fi
    created+=("$destination")
    created_source+=("$source")
    created_inode+=("$identity")
    if [[ $destination == "$acme_config" || $destination == "$tls_config" ]]; then added_nginx=true; fi
    rm -- "$temporary"
}

cleanup() {
    local status=$? index path
    trap - EXIT
    if (( status != 0 )); then
        set +e
        if $added_timer; then systemctl disable --now "$renewal.timer" || status=2; fi
        for index in "${!created[@]}"; do
            path=${created[$index]}
            if [[ ! -L $path && $(stat -c '%d:%i' "$path" 2>/dev/null) == "${created_inode[$index]}" ]] &&
                cmp -s "${created_source[$index]}" "$path"; then
                mv -T -- "$path" "$scratch/rollback-$(basename "$path")" || status=2
            else
                printf 'Configuration changed during TLS setup: %s\n' "$path" >&2
                status=2
            fi
        done
        systemctl daemon-reload || status=2
        if $added_nginx; then
            nginx -t && systemctl reload nginx || status=2
            if [[ $(served_certificate -servername "$existing_name") != "$before" ]]; then status=2; fi
        fi
        printf 'TLS setup failed; retained setup and rollback evidence at %s (status %s)\n' "$scratch" "$status" >&2
        exit "$status"
    fi
    rm -f -- "$scratch/acme.conf" "$scratch/site.conf" "$scratch/$renewal.service" "$scratch/$renewal.timer"
    rmdir -- "$scratch"
}
trap cleanup EXIT

cat > "$scratch/acme.conf" <<EOF
location ^~ /.well-known/acme-challenge/ {
    root $webroot;
    default_type text/plain;
    try_files \$uri =404;
}
EOF
install_config "$scratch/acme.conf" "$acme_config" 0644
if $added_nginx; then
    nginx -t
    systemctl reload nginx
fi

if [[ ! -f "$lineage/cert.pem" ]]; then
    issuance=(certonly --webroot -w "$webroot" --ip-address "$ip" --cert-name "$project-ip"
        --required-profile shortlived --agree-tos --register-unsafely-without-email)
    run_certbot "${issuance[@]}" --dry-run
    run_certbot "${issuance[@]}"
elif ! validate_ip_certificate; then
    run_certbot renew --cert-name "$project-ip" --required-profile shortlived --no-random-sleep-on-renew
fi
validate_ip_certificate

cat > "$scratch/site.conf" <<EOF
server {
    listen 443 ssl default_server;
    listen [::]:443 ssl default_server;
    server_name $ip;
    ssl_certificate $lineage/fullchain.pem;
    ssl_certificate_key $lineage/privkey.pem;

    location = ${route%/} {
        return 302 $route\$is_args\$args;
    }
    location ^~ $route {
        alias $root/current/;
        index index.html;
        add_header Cache-Control "no-store" always;
        add_header X-Content-Type-Options "nosniff" always;
    }
    location / { return 404; }
}
EOF
install_config "$scratch/site.conf" "$tls_config" 0644
nginx -t
systemctl reload nginx
wait_for_ip_certificate
[[ $(served_certificate -servername "$existing_name") == "$before" ]]
curl --noproxy '*' --connect-to "$ip:443:127.0.0.1:443" --fail --silent --show-error \
    --max-time 12 "https://$ip${route}release.json" | cmp -s - "$root/current/release.json"

install_config "$0" "$tls/manage.sh" 0755
cat > "$scratch/$renewal.service" <<EOF
[Unit]
Description=Renew the $project IP TLS certificate
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=$tls/manage.sh renew $root $route $ip $certbot $existing_name
TimeoutStartSec=4min
UMask=0077
NoNewPrivileges=yes
PrivateTmp=yes
ProtectSystem=full
EOF
cat > "$scratch/$renewal.timer" <<EOF
[Unit]
Description=Check the $project IP TLS certificate renewal every six hours

[Timer]
OnCalendar=*-*-* 00,06,12,18:00:00 UTC
RandomizedDelaySec=15min
Persistent=true

[Install]
WantedBy=timers.target
EOF
systemd-analyze verify "$scratch/$renewal.service" "$scratch/$renewal.timer"
install_config "$scratch/$renewal.service" "/etc/systemd/system/$renewal.service" 0644
install_config "$scratch/$renewal.timer" "/etc/systemd/system/$renewal.timer" 0644
systemctl daemon-reload
if ! systemctl is-enabled --quiet "$renewal.timer"; then added_timer=true; fi
systemctl enable --now "$renewal.timer"
systemctl is-active --quiet "$renewal.timer"
openssl x509 -in "$lineage/cert.pem" -noout -issuer -enddate -ext subjectAltName
printf 'IP HTTPS and renewal timer verified: https://%s%s\n' "$ip" "$route"
