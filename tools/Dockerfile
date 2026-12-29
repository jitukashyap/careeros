FROM python:3.12-slim
WORKDIR /service
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY career_mcp.py .
ENV CAREEROS_EXPORT=/data/tracker.json
USER 65532:65532
ENTRYPOINT ["python","-B","career_mcp.py"]
