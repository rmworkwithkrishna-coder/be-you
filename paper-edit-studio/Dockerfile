FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY studio ./studio
COPY run.py .
ENV STUDIO_DATA=/data \
    STUDIO_FOOTAGE_ROOT=/footage \
    STUDIO_BEHIND_PROXY=1 \
    PYTHONUNBUFFERED=1
EXPOSE 8765
CMD ["python", "run.py", "--host", "0.0.0.0", "--no-browser"]
