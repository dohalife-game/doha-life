FROM python:3.13-slim
WORKDIR /app
COPY index.html ./
COPY css ./css
COPY js ./js
COPY data ./data
COPY assets ./assets
COPY server/server.py server/cloud.py server/life.py server/cars.py server/biz.py server/social.py ./server/
# Accounts: either mount a persistent disk at /data, or set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN.
ENV HOST=0.0.0.0 PORT=8765 DATA_DIR=/data TRUST_PROXY=1 PYTHONUNBUFFERED=1
EXPOSE 8765
CMD ["python", "server/server.py"]
