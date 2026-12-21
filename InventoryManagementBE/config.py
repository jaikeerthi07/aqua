import os
from datetime import timedelta

class Config:
    # Database configuration (uses SQLite on Vercel, MySQL locally)
    BASE_DIR = os.path.abspath(os.path.dirname(__file__))
    IS_VERCEL = bool(os.environ.get('VERCEL') or os.environ.get('USE_SQLITE'))
    if IS_VERCEL:
        SQLALCHEMY_DATABASE_URI = os.environ.get(
            'DATABASE_URL',
            'sqlite:////tmp/lucky_aquarium.db'
        )
        UPLOAD_FOLDER = '/tmp/uploads'
    else:
        SQLALCHEMY_DATABASE_URI = os.environ.get(
            'DATABASE_URL',
            'mysql+pymysql://root:jaikeerthi07a@localhost:3306/lucky_aquarium'
        )
        UPLOAD_FOLDER = os.path.join(os.getcwd(), 'uploads')
    SQLALCHEMY_TRACK_MODIFICATIONS = False

    # File upload configuration
    ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'pdf', 'docx', 'xlsx'}
    MAX_CONTENT_LENGTH = 16 * 1024 * 1024  # 16MB max file size
    
    # JWT Configuration
    JWT_SECRET_KEY = os.environ.get('JWT_SECRET_KEY', 'your-secret-key-change-this-in-production')
    JWT_TOKEN_LOCATION = ['headers']
    JWT_HEADER_NAME = 'Authorization'
    JWT_HEADER_TYPE = 'Bearer'
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(hours=24)