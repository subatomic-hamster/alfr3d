import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { 
  Layout, 
  VoiceCall, 
  FileSearch, 
  ConversationHistory, 
  SystemDashboard 
} from '@/components';
import { useSocket } from '@/hooks/useSocket';

// Temporary user ID - in production this would come from auth
const USER_ID = 'user-1';

function AppContent() {
  // Initialize socket connection
  useSocket(USER_ID);

  return (
    <Layout>
      <Routes>
        <Route 
          path="/" 
          element={
            <div className="flex items-center justify-center min-h-[calc(100vh-4rem)] md:min-h-screen p-4 pb-20 md:pb-4">
              <VoiceCall userId={USER_ID} />
            </div>
          } 
        />
        <Route 
          path="/files" 
          element={
            <div className="h-[calc(100vh-4rem)] md:h-screen pb-16 md:pb-0">
              <FileSearch />
            </div>
          } 
        />
        <Route 
          path="/history" 
          element={
            <div className="h-[calc(100vh-4rem)] md:h-screen pb-16 md:pb-0">
              <ConversationHistory />
            </div>
          } 
        />
        <Route 
          path="/system" 
          element={
            <div className="min-h-[calc(100vh-4rem)] md:min-h-screen pb-20 md:pb-0">
              <SystemDashboard />
            </div>
          } 
        />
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
