# Build, test and pack Leike without installing Node.js, gjs or GLib tools on the host.
# Works with both Docker and Podman (see bin/docker).
FROM docker.io/library/node:22-trixie-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        gjs \
        libglib2.0-bin \
        zip \
        git \
    && rm -rf /var/lib/apt/lists/* \
    && git config --system --add safe.directory /work

WORKDIR /work
