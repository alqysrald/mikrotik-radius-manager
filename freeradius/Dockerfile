FROM freeradius/freeradius-server:latest

RUN apt-get update && apt-get install -y --no-install-recommends \
    freeradius-postgresql \
    && rm -rf /var/lib/apt/lists/*

EXPOSE 1812/udp 1813/udp

CMD ["freeradius", "-f", "-l", "stdout"]
