from fastapi import FastAPI

app = FastAPI()

@app.get('/jobs')
def list_jobs():
    return {"jobs": []}
