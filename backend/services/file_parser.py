import io
import PyPDF2
import docx
from langchain_text_splitters import RecursiveCharacterTextSplitter

def parse_file_content(filename: str, file_bytes: bytes) -> str:
    ext = filename.split('.')[-1].lower()
    
    if ext == 'txt':
        text = file_bytes.decode('utf-8', errors='ignore')
    elif ext == 'pdf':
        text = _parse_pdf(file_bytes)
    elif ext in ['doc', 'docx']:
        text = _parse_docx(file_bytes)
    else:
        raise ValueError(f"Unsupported file extension: {ext}")

    # Process large 50-page docs gracefully
    splitter = RecursiveCharacterTextSplitter(chunk_size=50000, chunk_overlap=1000)
    chunks = splitter.split_text(text)
    
    # Simulated map-reduce extraction - joining chunks for unified context
    return "\n---CHUNK BOUNDARY---\n".join(chunks)

def _parse_pdf(file_bytes: bytes) -> str:
    reader = PyPDF2.PdfReader(io.BytesIO(file_bytes))
    text = ""
    for page in reader.pages:
        extracted = page.extract_text()
        if extracted:
            text += extracted + "\n"
    return text

def _parse_docx(file_bytes: bytes) -> str:
    doc = docx.Document(io.BytesIO(file_bytes))
    text = ""
    for para in doc.paragraphs:
        text += para.text + "\n"
    return text
