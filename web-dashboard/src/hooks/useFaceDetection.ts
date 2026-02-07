import { useEffect, useRef, useState, useCallback } from 'react';
import * as faceapi from '@vladmandic/face-api';

export interface DetectedFace {
  id: string;
  box: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  descriptor: Float32Array | null;
  landmarks: faceapi.FaceLandmarks68 | null;
  confidence: number;
  dataUrl?: string; // Base64 image of the cropped face
}

export interface FaceDetectionOptions {
  /** Detection interval in milliseconds (default: 100ms = 10 FPS) */
  detectionInterval?: number;
  /** Minimum confidence threshold (default: 0.5) */
  minConfidence?: number;
  /** Whether to compute face descriptors for recognition (default: true) */
  withDescriptors?: boolean;
  /** Whether to compute face landmarks (default: true) */
  withLandmarks?: boolean;
  /** Use TinyFaceDetector (faster) or SSD MobileNet (more accurate) */
  useTinyModel?: boolean;
}

export interface UseFaceDetectionReturn {
  /** Reference to attach to video element */
  videoRef: React.RefObject<HTMLVideoElement>;
  /** Reference to attach to canvas overlay element */
  canvasRef: React.RefObject<HTMLCanvasElement>;
  /** Whether models are loaded and ready */
  isModelLoaded: boolean;
  /** Whether webcam is active */
  isWebcamActive: boolean;
  /** Error message if any */
  error: string | null;
  /** Currently detected faces */
  detectedFaces: DetectedFace[];
  /** Start webcam and detection */
  startDetection: () => Promise<void>;
  /** Stop webcam and detection */
  stopDetection: () => void;
  /** Model loading progress (0-100) */
  loadingProgress: number;
}

const MODEL_URL = '/models';

/**
 * Custom hook for face detection using face-api.js
 */
export function useFaceDetection(
  options: FaceDetectionOptions = {}
): UseFaceDetectionReturn {
  const {
    detectionInterval = 100,
    minConfidence = 0.5,
    withDescriptors = true,
    withLandmarks = true,
    useTinyModel = false,
  } = options;

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectionLoopRef = useRef<number | null>(null);
  const faceIdCounterRef = useRef(0);

  const [isModelLoaded, setIsModelLoaded] = useState(false);
  const [isWebcamActive, setIsWebcamActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detectedFaces, setDetectedFaces] = useState<DetectedFace[]>([]);
  const [loadingProgress, setLoadingProgress] = useState(0);

  // Load face-api.js models
  useEffect(() => {
    let mounted = true;

    const loadModels = async () => {
      try {
        setLoadingProgress(10);

        // Load face detection model
        if (useTinyModel) {
          await faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL);
        } else {
          await faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL);
        }
        if (!mounted) return;
        setLoadingProgress(40);

        // Load face landmark model (for better face alignment)
        if (withLandmarks) {
          await faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL);
          if (!mounted) return;
          setLoadingProgress(70);
        }

        // Load face recognition model (for generating descriptors)
        if (withDescriptors) {
          await faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL);
          if (!mounted) return;
          setLoadingProgress(100);
        }

        if (mounted) {
          setIsModelLoaded(true);
          console.log('Face detection models loaded successfully');
        }
      } catch (err) {
        console.error('Failed to load face detection models:', err);
        if (mounted) {
          setError(
            `Failed to load face detection models: ${err instanceof Error ? err.message : String(err)}`
          );
        }
      }
    };

    loadModels();

    return () => {
      mounted = false;
    };
  }, [useTinyModel, withLandmarks, withDescriptors]);

  // Generate unique face ID
  const generateFaceId = useCallback(() => {
    faceIdCounterRef.current += 1;
    return `face-${Date.now()}-${faceIdCounterRef.current}`;
  }, []);

  // Face detection loop
  const runDetection = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current || !isModelLoaded) {
      return;
    }

    const video = videoRef.current;
    const canvas = canvasRef.current;

    // Ensure video is playing and has dimensions
    if (video.paused || video.ended || video.videoWidth === 0) {
      return;
    }

    // Resize canvas to match video
    const displaySize = { width: video.videoWidth, height: video.videoHeight };
    faceapi.matchDimensions(canvas, displaySize);

    try {
      // Detect faces
      let detections: faceapi.WithFaceDescriptor<
        faceapi.WithFaceLandmarks<{ detection: faceapi.FaceDetection }>
      >[];

      const detectionOptions = useTinyModel
        ? new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: minConfidence })
        : new faceapi.SsdMobilenetv1Options({ minConfidence });

      if (withDescriptors && withLandmarks) {
        detections = await faceapi
          .detectAllFaces(video, detectionOptions)
          .withFaceLandmarks()
          .withFaceDescriptors();
      } else if (withLandmarks) {
        const landmarkDetections = await faceapi
          .detectAllFaces(video, detectionOptions)
          .withFaceLandmarks();
        detections = landmarkDetections.map((d) => ({
          ...d,
          descriptor: new Float32Array(128), // Empty descriptor
        })) as typeof detections;
      } else {
        const basicDetections = await faceapi.detectAllFaces(video, detectionOptions);
        detections = basicDetections.map((d) => ({
          detection: d,
          landmarks: null as unknown as faceapi.FaceLandmarks68,
          descriptor: new Float32Array(128),
        })) as unknown as typeof detections;
      }

      // Resize detections to match display size
      const resizedDetections = faceapi.resizeResults(detections, displaySize);

      // Convert to our DetectedFace format
      const faces: DetectedFace[] = await Promise.all(resizedDetections.map(async (detection) => {
        const { x, y, width, height } = detection.detection.box;
        
        // Extract face crop
        let dataUrl: string | undefined;
        try {
          const tempCanvas = document.createElement('canvas');
          // Add some padding for better recognition context (InsightFace likes it)
          const padding = 20;
          const padX = Math.max(0, x - padding);
          const padY = Math.max(0, y - padding);
          const padW = Math.min(video.videoWidth - padX, width + padding * 2);
          const padH = Math.min(video.videoHeight - padY, height + padding * 2);

          tempCanvas.width = padW;
          tempCanvas.height = padH;
          const tempCtx = tempCanvas.getContext('2d');
          
          if (tempCtx) {
            tempCtx.drawImage(video, padX, padY, padW, padH, 0, 0, padW, padH);
            dataUrl = tempCanvas.toDataURL('image/jpeg', 0.8);
          }
        } catch (e) {
          console.error('Failed to crop face:', e);
        }

        return {
          id: generateFaceId(),
          box: { x, y, width, height },
          descriptor: withDescriptors ? detection.descriptor : null,
          landmarks: withLandmarks ? detection.landmarks : null,
          confidence: detection.detection.score,
          dataUrl
        };
      }));

      setDetectedFaces(faces);

      // Draw detections on canvas
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Draw bounding boxes
        faces.forEach((face) => {
          const { x, y, width, height } = face.box;

          // Draw box
          ctx.strokeStyle = '#00ff00';
          ctx.lineWidth = 2;
          ctx.strokeRect(x, y, width, height);

          // Draw label background
          const label = '?'; // Unknown face - will be replaced with name in Phase 4
          ctx.font = '16px Arial';
          const textWidth = ctx.measureText(label).width;
          const textHeight = 20;
          const padding = 4;

          ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
          ctx.fillRect(
            x,
            y + height + 2,
            textWidth + padding * 2,
            textHeight + padding
          );

          // Draw label text
          ctx.fillStyle = '#00ff00';
          ctx.fillText(label, x + padding, y + height + textHeight);

          // Draw confidence
          const confidenceText = `${Math.round(face.confidence * 100)}%`;
          ctx.font = '12px Arial';
          ctx.fillStyle = '#ffffff';
          ctx.fillText(confidenceText, x + padding, y - 5);
        });
      }
    } catch (err) {
      console.error('Face detection error:', err);
    }
  }, [isModelLoaded, useTinyModel, minConfidence, withDescriptors, withLandmarks, generateFaceId]);

  // Start webcam and detection
  const startDetection = useCallback(async () => {
    if (!isModelLoaded) {
      setError('Models not loaded yet');
      return;
    }

    try {
      // Request webcam access
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user',
        },
        audio: false,
      });

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setIsWebcamActive(true);
        setError(null);

        // Start detection loop
        const detectLoop = () => {
          runDetection();
          detectionLoopRef.current = window.setTimeout(detectLoop, detectionInterval);
        };
        detectLoop();
      }
    } catch (err) {
      console.error('Failed to start webcam:', err);
      setError(
        `Failed to access webcam: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }, [isModelLoaded, detectionInterval, runDetection]);

  // Stop webcam and detection
  const stopDetection = useCallback(() => {
    // Stop detection loop
    if (detectionLoopRef.current) {
      clearTimeout(detectionLoopRef.current);
      detectionLoopRef.current = null;
    }

    // Stop webcam stream
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    // Clear canvas
    if (canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      }
    }

    setIsWebcamActive(false);
    setDetectedFaces([]);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopDetection();
    };
  }, [stopDetection]);

  return {
    videoRef: videoRef as React.RefObject<HTMLVideoElement>,
    canvasRef: canvasRef as React.RefObject<HTMLCanvasElement>,
    isModelLoaded,
    isWebcamActive,
    error,
    detectedFaces,
    startDetection,
    stopDetection,
    loadingProgress,
  };
}
