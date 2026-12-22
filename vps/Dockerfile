FROM rust:1-slim-bookworm AS build
WORKDIR /app
COPY Cargo.* ./
COPY src src
RUN cargo build --locked --release -j 2
FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends firefox-esr tigervnc-standalone-server xauth openbox fonts-liberation fonts-noto-color-emoji ca-certificates procps util-linux tini && rm -rf /var/lib/apt/lists/*
COPY --from=build /app/target/release/cosmic /usr/local/bin/cosmic
COPY --chmod=755 launch /launch
ENTRYPOINT ["tini","--","cosmic"]
