from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.responses import FileResponse
from hashlib import sha256
from pathlib import Path
import json
import secrets
from fastapi.middleware.cors import CORSMiddleware


app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:5500"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Storage directory
BASE_DIR = Path(__file__).resolve().parents[2]

STORAGE_DIR = BASE_DIR/"storage"
METADATA_FILE = BASE_DIR/"files.json"
STORAGE_DIR.mkdir(parents=True, exist_ok=True)

def read_metadata():
    if not METADATA_FILE.exists():
        return []
    with open(METADATA_FILE,"r") as f:
        return json.load(f)


def save_metadata(data):
    temp_file = METADATA_FILE.with_suffix(".tmp")
    with open(temp_file,"w") as f:
        json.dump(data,f,indent=4)

    temp_file.replace(METADATA_FILE)



@app.get("/")
def home():
    return {"message": "Welcome to HashVault"}


@app.get("/health")
def health():
    return {"message": "API is Healthy"}


@app.get("/files/{storage_name}")
def download_file(storage_name : str):
    files = read_metadata()
    for file in files:
        if(file["storage_name"] == storage_name):
            file_path = STORAGE_DIR/storage_name
            if not file_path.is_file():
                raise HTTPException(404,detail="File Not Found...")
            
            return FileResponse(
                path=file_path,
                media_type = file["content_type"],
                filename=file["filename"]
            )
    raise HTTPException(404,detail="File Not Found....")


@app.get("/files/{storage_name}/verify")
def check_file(storage_name:str):
    files = read_metadata()
    for file in files:
        if(file["storage_name"] == storage_name):
            file_path = STORAGE_DIR/storage_name
            hasher = sha256()
            if not file_path.is_file():
                raise HTTPException(
                    status_code=404,
                    detail="Stored File not found"
                )
            
            with open(file_path,"rb") as o_file:
                while chunk := o_file.read(1024*1024):
                    hasher.update(chunk)
            
            
            digest = hasher.hexdigest()
            if(digest == file["hash"]):
                return {
                    "filename":file["filename"],
                    "verification":"success"
                }
            else:
                return {"filename":file["filename"],"verification":"failure"};

    raise HTTPException(404,detail="File Not Found")


@app.get("/files")
def get_files():
    return {"files":read_metadata()}


@app.post("/files")
async def upload_file(uploaded_file: UploadFile = File(...)):

    # Generate random storage filename
    storage_name = secrets.token_hex(16)

    # Complete storage path
    storage_path = STORAGE_DIR / storage_name

    # Initialize SHA-256
    hasher = sha256()

    file_size = 0

    try:
        # Open output file only once
        with open(storage_path, "xb") as output_file:

            # Read file in 1 MB chunks
            while chunk := await uploaded_file.read(1024 * 1024):

                # Update hash
                hasher.update(chunk)

                # Write chunk to disk
                output_file.write(chunk)

                file_size += len(chunk)

        # Calculate final hash
        digest = hasher.hexdigest()

        metadata = {
            "filename": uploaded_file.filename,
            "content_type":uploaded_file.content_type,
            "storage_name": storage_name,
            "size": file_size,
            "algorithm": "SHA-256",
            "hash": digest
        }
        obj = read_metadata()
        obj.append(metadata)

        save_metadata(obj)

        return metadata

    except Exception:
        # Remove incomplete file if something goes wrong
        storage_path.unlink(missing_ok=True)
        raise HTTPException(
            status_code=500,
            detail="File upload failed"
        )

    finally:
        await uploaded_file.close()

