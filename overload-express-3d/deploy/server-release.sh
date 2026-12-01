#!/usr/bin/env bash
set -Eeuo pipefail

action=$1
root=$2
route=$3
host=$4
config=$5
release_id=$6
staging=$7
[[ $root =~ ^/opt/[a-z0-9-]+$ && $route =~ ^/[a-z0-9-]+/$ ]]
[[ $host =~ ^[0-9.]+$ && $config =~ ^/etc/nginx/public-apps\.d/[a-z0-9-]+\.conf$ ]]
[[ $release_id =~ ^[a-f0-9]{12}-[0-9]{8}T[0-9]{9}Z$ ]]
[[ $staging =~ ^/tmp/overload-express-3d\.[a-zA-Z0-9]+$ ]]

install -d -m 0755 "$root/releases"
exec 9>"$root/.deploy.lock"
flock -x 9

release="$root/releases/$release_id"
www="$release/www"
current="$root/current"

verify_http() {
    local candidate=$1
    local expected path actual
    while read -r expected path; do
        actual=$(curl --fail --silent --show-error --max-time 8 -H "Host: $host" \
            "http://127.0.0.1$route$path" | sha256sum) || return
        if [[ $expected != "${actual%% *}" ]]; then
            printf 'HTTP hash mismatch: %s\n' "$path" >&2
            return 1
        fi
    done < "$candidate/files.sha256"
}

restore() {
    local previous
    previous=$(cat "$release/previous") || return 1
    if [[ -n $previous ]]; then
        ln -s "$previous" "$root/.rollback-$release_id" || return 1
        mv -T "$root/.rollback-$release_id" "$current" || return 1
    elif [[ -L $current && $(readlink "$current") == "$www" ]]; then
        rm -- "$current" || return 1
    fi
    if [[ -f $release/added-nginx && -f $config ]]; then
        cmp -s "$release/nginx.conf" "$config" || return 1
        rm -- "$config" || return 1
        nginx -t || return 1
        systemctl reload nginx || return 1
    fi
    if [[ -n $previous ]]; then
        verify_http "$(dirname "$previous")" || return 1
    else
        [[ ! -e $current && ! -e $config ]] || return 1
        [[ $(systemctl is-active nginx) == active ]] || return 1
    fi
    printf 'Rollback verified for %s\n' "$release_id"
}

if [[ $action == rollback ]]; then
    if [[ ! -L $current || $(readlink "$current") != "$www" ]]; then
        printf 'Release %s is not active\n' "$release_id"
        exit
    fi
    [[ -d $release ]]
    restore
    exit
fi
[[ $action == activate ]]

[[ ! -e $release ]]
[[ ! -e $current || -L $current ]]
previous=
if [[ -L $current ]]; then
    previous=$(readlink -f "$current")
    [[ $previous == "$root/releases/"*/www && -f $(dirname "$previous")/files.sha256 ]]
    [[ -f $config ]]
else
    [[ ! -e $config && ! -L $config ]]
fi

(cd "$staging" && sha256sum --check --status archive.sha256)
install -d -m 0755 "$www"
tar --no-same-owner --no-same-permissions -xzf "$staging/site.tar.gz" -C "$www"
install -m 0644 "$staging/files.sha256" "$release/files.sha256"
printf '%s\n' "$previous" > "$release/previous"
(cd "$www" && sha256sum --check --status "$release/files.sha256")
[[ -s $www/index.html && -s $www/release.json ]]

cat > "$release/nginx.conf" <<EOF
location = ${route%/} {
    return 302 $route\$is_args\$args;
}
location ^~ $route {
    alias $current/;
    index index.html;
    add_header Cache-Control "no-store" always;
    add_header X-Content-Type-Options "nosniff" always;
}
EOF
if [[ -f $config ]]; then
    cmp -s "$release/nginx.conf" "$config"
fi

on_activation_error() {
    local status=$?
    trap - ERR
    restore || { printf 'Rollback verification failed for %s\n' "$release_id" >&2; exit 2; }
    exit "$status"
}
trap on_activation_error ERR
ln -s "$www" "$root/.activate-$release_id"
mv -T "$root/.activate-$release_id" "$current"
if [[ ! -f $config ]]; then
    touch "$release/added-nginx"
    install -m 0644 "$release/nginx.conf" "$config"
    nginx -t
    systemctl reload nginx
fi
for attempt in 1 2 3 4 5; do
    if verify_http "$release"; then
        trap - ERR
        printf 'Activated and verified %s (%s files)\n' "$release_id" "$(wc -l < "$release/files.sha256")"
        exit
    fi
    sleep 1
done
false
