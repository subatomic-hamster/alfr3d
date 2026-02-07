import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { 
  Layout, 
  FileSearch, 
  ConversationHistory, 
  SystemDashboard,
  Chat,
  FaceRecognition,
  Contacts
} from '@/components';
import { 
  ProtectedRoute, 
  LoginPage, 
  CallbackPage, 
  useAuth 
} from '@/auth';
import { useEffect, useState } from 'react';
import { socketClient } from '@/lib/socket';
import { apiClient } from '@/lib/api';

function AppContent() {
  const { user, isAuthenticated, isLoading, getAccessToken } = useAuth();
  const [userInitialized, setUserInitialized] = useState(false);

  // Initialize user in MongoDB and socket connection
  useEffect(() => {
    if (isLoading || !isAuthenticated || !user) {
      return;
    }

    const initUserAndSocket = async () => {
      try {
        const token = await getAccessToken();
        
        // Get or create user in MongoDB (this returns the MongoDB user with _id)
        const response = await apiClient.getCurrentUser(token);
        if (!response.success) {
          console.error('Failed to initialize user:', response.error);
          return;
        }
        
        console.log('User initialized in MongoDB:', response.data);
        setUserInitialized(true);
        
        // Connect socket with auth token
        await socketClient.connectWithAuth(token);
      } catch (error) {
        console.error('Failed to initialize user and socket:', error);
      }
    };

    initUserAndSocket();

    return () => {
      // Don't disconnect on unmount to maintain connection across navigation
    };
  }, [isAuthenticated, isLoading, user, getAccessToken]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background relative overflow-hidden">
        {/* Ambient glow */}
        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[500px] h-[500px] bg-primary/[0.03] rounded-full blur-[120px]" />
        
        <div className="flex flex-col items-center gap-5 relative z-10 animate-fade-up">
          {/* Spinner */}
          <div className="relative w-14 h-14">
            <div className="absolute inset-0 rounded-xl border-2 border-primary/10" />
            <div className="absolute inset-0 rounded-xl border-2 border-transparent border-t-primary animate-spin" />
            <div className="absolute inset-2 rounded-lg bg-primary/5 flex items-center justify-center">
              <span className="text-primary text-xs font-bold" style={{ fontFamily: "'DM Sans', sans-serif" }}>A3</span>
            </div>
          </div>
          <div className="text-center">
            <p className="text-muted-foreground text-[13px]" style={{ fontFamily: "'DM Sans', sans-serif" }}>Initializing...</p>
          </div>
      <div className="flex items-center justify-center min-h-screen bg-zinc-950">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
          <p className="text-zinc-400">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <Layout>
      <Routes>
        <Route 
          path="/" 
          element={
            <ProtectedRoute>
              <div className="h-[calc(100vh-3.5rem)] md:h-screen pb-16 md:pb-0">
              <div className="h-[calc(100vh-4rem)] md:h-screen pb-16 md:pb-0">
                <FaceRecognition />
              </div>
            </ProtectedRoute>
          } 
        />
        <Route 
          path="/faces" 
          element={<Navigate to="/" replace />}
        />
        <Route 
          path="/files" 
          element={
            <ProtectedRoute>
              <div className="h-[calc(100vh-3.5rem)] md:h-screen pb-16 md:pb-0">
              <div className="h-[calc(100vh-4rem)] md:h-screen pb-16 md:pb-0">
                <FileSearch />
              </div>
            </ProtectedRoute>
          } 
        />
        <Route 
          path="/history" 
          element={
            <ProtectedRoute>
              <div className="h-[calc(100vh-3.5rem)] md:h-screen pb-16 md:pb-0">
              <div className="h-[calc(100vh-4rem)] md:h-screen pb-16 md:pb-0">
                <ConversationHistory />
              </div>
            </ProtectedRoute>
          } 
        />
        <Route 
          path="/system" 
          element={
            <ProtectedRoute>
              <div className="min-h-[calc(100vh-3.5rem)] md:min-h-screen pb-20 md:pb-0">
              <div className="min-h-[calc(100vh-4rem)] md:min-h-screen pb-20 md:pb-0">
                <SystemDashboard />
              </div>
            </ProtectedRoute>
          } 
        />
        <Route 
          path="/chat" 
          element={
            <ProtectedRoute>
              <div className="h-[calc(100vh-3.5rem)] md:h-screen pb-16 md:pb-0">
              <div className="h-[calc(100vh-4rem)] md:h-screen pb-16 md:pb-0">
                <Chat />
              </div>
            </ProtectedRoute>
          } 
        />
        <Route 
          path="/contacts" 
          element={
            <ProtectedRoute>
              <div className="h-[calc(100vh-3.5rem)] md:h-screen pb-16 md:pb-0">
              <div className="h-[calc(100vh-4rem)] md:h-screen pb-16 md:pb-0">
                <Contacts />
              </div>
            </ProtectedRoute>
          } 
        />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/callback" element={<CallbackPage />} />
      </Routes>
    </Layout>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  );
}
