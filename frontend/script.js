
// ==========================================
// FILEPORT - FRONTEND APPLICATION
// ==========================================

const API_BASE_URL = "http://127.0.0.1:8000";


// ==========================================
// DOM ELEMENTS
// ==========================================

const fileInput = document.getElementById("file-input");
const browseBtn = document.getElementById("browse-btn");
const dropZone = document.getElementById("drop-zone");

const fileList = document.getElementById("file-list");
const totalFiles = document.getElementById("total-files");
const totalStorage = document.getElementById("total-storage");

const uploadMessage = document.getElementById("upload-message");
const refreshBtn = document.getElementById("refresh-btn");


// ==========================================
// UTILITY FUNCTIONS
// ==========================================

function formatBytes(bytes) {
    if (bytes === 0) return "0 Bytes";

    const units = ["Bytes", "KB", "MB", "GB"];
    const index = Math.floor(Math.log(bytes) / Math.log(1024));

    const size = bytes / Math.pow(1024, index);

    return size.toFixed(2) + " " + units[index];
}


function showMessage(message, type) {
    uploadMessage.textContent = message;

    uploadMessage.className =
        type === "success"
            ? "success-message"
            : "error-message";
}


// ==========================================
// CHECK BACKEND CONNECTION
// ==========================================

async function checkBackend() {

    const statusElement = document.querySelector(".system-status");

    try {

        const response = await fetch(
            `${API_BASE_URL}/health`
        );

        if (!response.ok) {
            throw new Error("Backend unavailable");
        }

        statusElement.innerHTML =
            '<span class="status-dot"></span> API CONNECTION';

        statusElement.style.color = "#39ff88";

    } catch (error) {

        statusElement.textContent = "API OFFLINE";
        statusElement.style.color = "#ff5555";

        console.error("Backend connection failed:", error);
    }
}


// ==========================================
// FETCH AND DISPLAY FILES
// ==========================================

async function loadFiles() {

    fileList.innerHTML = `
        <tr>
            <td colspan="5" class="empty-state">
                Loading files...
            </td>
        </tr>
    `;

    try {

        const response = await fetch(
            `${API_BASE_URL}/files`
        );

        if (!response.ok) {
            throw new Error("Could not fetch files");
        }

        const data = await response.json();

        const files = data.files;

        // Update dashboard statistics

        totalFiles.textContent = files.length;

        const totalBytes = files.reduce(
            (sum, file) => sum + file.size,
            0
        );

        totalStorage.textContent = formatBytes(totalBytes);

        // Handle empty storage

        if (files.length === 0) {

            fileList.innerHTML = `
                <tr>
                    <td colspan="5" class="empty-state">
                        No files found. Upload your first file!
                    </td>
                </tr>
            `;

            return;
        }

        // Clear previous file entries

        fileList.replaceChildren();

        // Create a row for every file

        files.forEach(file => {

            const row = document.createElement("tr");

            // Filename

            const nameCell = document.createElement("td");
            nameCell.textContent = file.filename;

            // Size

            const sizeCell = document.createElement("td");
            sizeCell.textContent = formatBytes(file.size);

            // Algorithm

            const algorithmCell = document.createElement("td");
            algorithmCell.textContent = file.algorithm;

            // Verification status

            const statusCell = document.createElement("td");

            const statusBadge = document.createElement("span");
            statusBadge.className = "file-status unchecked";
            statusBadge.textContent = "NOT CHECKED";

            statusCell.appendChild(statusBadge);

            // Actions

            const actionCell = document.createElement("td");

            const downloadBtn = document.createElement("button");
            downloadBtn.textContent = "DOWNLOAD";
            downloadBtn.className = "file-action download-btn";

            downloadBtn.addEventListener("click", () => {
                downloadFile(file.storage_name);
            });

            const verifyBtn = document.createElement("button");
            verifyBtn.textContent = "VERIFY";
            verifyBtn.className = "file-action verify-btn";

            verifyBtn.addEventListener("click", () => {
                verifyFile(file.storage_name, statusBadge, verifyBtn);
            });

            actionCell.append(downloadBtn, verifyBtn);

            // Assemble row

            row.append(
                nameCell,
                sizeCell,
                algorithmCell,
                statusCell,
                actionCell
            );

            fileList.appendChild(row);

        });

    } catch (error) {

        console.error("Error loading files:", error);

        fileList.innerHTML = `
            <tr>
                <td colspan="5" class="empty-state">
                    Unable to load files. Check backend connection.
                </td>
            </tr>
        `;
    }
}


// ==========================================
// UPLOAD FILE
// ==========================================

async function uploadFile(file) {

    if (!file) return;

    showMessage("Uploading and calculating SHA-256...", "success");

    const formData = new FormData();

    formData.append("uploaded_file", file);

    try {

        const response = await fetch(
            `${API_BASE_URL}/files`,
            {
                method: "POST",
                body: formData
            }
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.detail || "Upload failed");
        }

        showMessage(
            `Successfully uploaded: ${result.filename}`,
            "success"
        );

        console.log("Uploaded file metadata:", result);

        // Refresh file list

        await loadFiles();

    } catch (error) {

        console.error("Upload error:", error);

        showMessage(error.message, "error");
    }
}


// ==========================================
// DOWNLOAD FILE
// ==========================================

function downloadFile(storageName) {

    const url =
        `${API_BASE_URL}/files/${encodeURIComponent(storageName)}`;

    window.location.href = url;
}


// ==========================================
// VERIFY FILE INTEGRITY
// ==========================================

async function verifyFile(storageName, statusBadge, verifyBtn) {

    verifyBtn.disabled = true;
    verifyBtn.textContent = "CHECKING...";

    statusBadge.textContent = "VERIFYING";
    statusBadge.className = "file-status unchecked";

    try {

        const response = await fetch(
            `${API_BASE_URL}/files/${encodeURIComponent(storageName)}/verify`
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.detail || "Verification failed");
        }

        if (result.verification === "success") {

            statusBadge.textContent = "VERIFIED";
            statusBadge.className = "file-status verified";

        } else {

            statusBadge.textContent = "TAMPERED";
            statusBadge.className = "file-status tampered";

        }

    } catch (error) {

        console.error("Verification error:", error);

        statusBadge.textContent = "ERROR";
        statusBadge.className = "file-status tampered";

    } finally {

        verifyBtn.disabled = false;
        verifyBtn.textContent = "VERIFY";

    }
}


// ==========================================
// FILE SELECTION
// ==========================================

browseBtn.addEventListener("click", () => {
    fileInput.click();
});


fileInput.addEventListener("change", () => {

    const file = fileInput.files[0];

    if (file) {
        uploadFile(file);
    }

    // Allows selecting the same file again

    fileInput.value = "";
});


// ==========================================
// DRAG AND DROP
// ==========================================

dropZone.addEventListener("dragover", (event) => {

    event.preventDefault();

    dropZone.classList.add("drag-over");

});


dropZone.addEventListener("dragleave", () => {

    dropZone.classList.remove("drag-over");

});


dropZone.addEventListener("drop", (event) => {

    event.preventDefault();

    dropZone.classList.remove("drag-over");

    const file = event.dataTransfer.files[0];

    if (file) {
        uploadFile(file);
    }

});


// ==========================================
// REFRESH BUTTON
// ==========================================

refreshBtn.addEventListener("click", () => {

    loadFiles();

    checkBackend();

});


// ==========================================
// APPLICATION INITIALIZATION
// ==========================================

checkBackend();

loadFiles();
