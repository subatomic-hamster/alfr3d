import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { 
  Layout, 
  VoiceCall, 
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
import { useEffect } from 'react';
import { socketClient } from '@/lib/socket';

function AppContent() {
  const { user, isAuthenticated, isLoading, getAccessToken } = useAuth();

  // Initialize socket connection with auth token
  useEffect(() => {
    if (isLoading || !isAuthenticated || !user) {
      return;
    }

    const initSocket = async () => {
      try {
        const token = await getAccessToken();
        await socketClient.connectWithAuth(token);
      } catch (error) {
        console.error('Failed to connect socket:', error);
      }
    };

    initSocket();

    return () => {
      // Don't disconnect on unmount to maintain connection across navigation
    };
  }, [isAuthenticated, isLoading, user, getAccessToken]);

  if (isLoading) {
    return (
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
              <div className="flex items-center justify-center min-h-[calc(100vh-4rem)] md:min-h-screen p-4 pb-20 md:pb-4">
                <VoiceCall userId={user?.auth0Id || 'anonymous'} />
              </div>
            </ProtectedRoute>
          } 
        />
        <Route 
          path="/files" 
          element={
            <ProtectedRoute>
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
              <div className="h-[calc(100vh-4rem)] md:h-screen pb-16 md:pb-0">
                <Chat />
              </div>
            </ProtectedRoute>
          } 
        />
        <Route 
          path="/faces" 
          element={
            <ProtectedRoute>
              <div className="h-[calc(100vh-4rem)] md:h-screen pb-16 md:pb-0">
                <FaceRecognition />
              </div>
            </ProtectedRoute>
          } 
        />
        <Route 
          path="/contacts" 
          element={
            <ProtectedRoute>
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
