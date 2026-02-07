import os
import cv2
import numpy as np
import insightface
from insightface.app import FaceAnalysis
from loguru import logger
from typing import Optional, Tuple, List, Dict
import base64
import json
import pickle
from pathlib import Path
from alfr3d.config import settings


class FaceRecognitionService:
    def __init__(self, models_dir: str = "models", faces_db_path: str = "faces_db.pkl"):
        self.models_dir = Path.home() / ".alfr3d" / models_dir
        self.faces_db_path = Path.home() / ".alfr3d" / faces_db_path
        self.models_dir.mkdir(parents=True, exist_ok=True)

        # Initialize InsightFace
        # providers: ['CUDAExecutionProvider', 'CoreMLExecutionProvider', 'CPUExecutionProvider']
        # We'll default to CPU for compatibility, but CoreML is better on Mac.
        # Auto-detect via available providers in onnxruntime if needed,
        # but insightface handles 'auto' reasonably well usually.
        logger.info("Initializing InsightFace (buffalo_l)...")
        try:
            self.app = FaceAnalysis(name="buffalo_l", root=str(self.models_dir))
            self.app.prepare(ctx_id=0, det_size=(640, 640))
            logger.info("InsightFace initialized successfully.")
        except Exception as e:
            logger.error(f"Failed to initialize InsightFace: {e}")
            self.app = None

        self.known_faces: Dict[str, List[np.ndarray]] = {}
        self.load_faces()

    def load_faces(self):
        """Load known faces from disk."""
        if self.faces_db_path.exists():
            try:
                with open(self.faces_db_path, "rb") as f:
                    self.known_faces = pickle.load(f)
                logger.info(f"Loaded {len(self.known_faces)} known identities.")
            except Exception as e:
                logger.error(f"Failed to load faces DB: {e}")
                self.known_faces = {}

    def save_faces(self):
        """Save known faces to disk."""
        try:
            with open(self.faces_db_path, "wb") as f:
                pickle.dump(self.known_faces, f)
            logger.info("Saved faces DB to disk.")
        except Exception as e:
            logger.error(f"Failed to save faces DB: {e}")

    def _base64_to_cv2(self, base64_string: str) -> Optional[np.ndarray]:
        """Convert base64 string to OpenCV image."""
        try:
            if "," in base64_string:
                base64_string = base64_string.split(",")[1]

            img_data = base64.b64decode(base64_string)
            nparr = np.frombuffer(img_data, np.uint8)
            img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            return img
        except Exception as e:
            logger.error(f"Failed to decode base64 image: {e}")
            return None

    def register_face(self, name: str, image_data: str) -> bool:
        """Register a new face (or add sample to existing) from base64 image."""
        if not self.app:
            return False

        img = self._base64_to_cv2(image_data)
        if img is None:
            return False

        faces = self.app.get(img)
        if len(faces) != 1:
            logger.warning(
                f"Registration failed: Found {len(faces)} faces, expected 1."
            )
            return False

        embedding = faces[0].normed_embedding

        if name not in self.known_faces:
            self.known_faces[name] = []

        self.known_faces[name].append(embedding)
        self.save_faces()
        logger.info(f"Registered face for user: {name}")
        return True

    def recognize(self, image_data: str, threshold: float = 0.5) -> List[Dict]:
        """
        Recognize faces in a base64 image.
        Returns list of {name, confidence, bbox}
        """
        if not self.app:
            return []

        img = self._base64_to_cv2(image_data)
        if img is None:
            return []

        faces = self.app.get(img)
        results = []

        for face in faces:
            embedding = face.normed_embedding
            best_name = "Unknown"
            best_score = 0.0

            for name, samples in self.known_faces.items():
                for sample in samples:
                    score = np.dot(embedding, sample)
                    if score > best_score:
                        best_score = score
                        best_name = name

            if best_score < threshold:
                best_name = "Unknown"

            results.append(
                {
                    "name": best_name,
                    "confidence": float(best_score),
                    "bbox": face.bbox.astype(int).tolist(),  # [x1, y1, x2, y2]
                }
            )

        return results
