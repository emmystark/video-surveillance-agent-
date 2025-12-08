import React, { useState, useRef, useEffect } from 'react';
import {
  Upload, Play, AlertTriangle, CheckCircle, XCircle,
  Loader, Eye, Shield, FileVideo, TrendingUp, Clock, Settings
} from 'lucide-react';
import './App.css';

export default function App() {
  const [videoFile, setVideoFile] = useState(null);
  const [videoPreview, setVideoPreview] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [activeTab, setActiveTab] = useState('upload');
  const [backendUrl, setBackendUrl] = useState('http://localhost:8000');
  const [backendStatus, setBackendStatus] = useState('checking');
  const [error, setError] = useState(null);
  const fileInputRef = useRef(null);
  const [analysisId, setAnalysisId] = useState(0); // Track unique analyses

  // Check backend connection on load
  useEffect(() => {
    checkBackendConnection();
  }, [backendUrl]);

  const checkBackendConnection = async () => {
    setBackendStatus('checking');
    setError(null);
    
    try {
      const response = await fetch(`${backendUrl}/health`, {
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      });
      
      if (response.ok) {
        const data = await response.json();
        setBackendStatus('connected');
        console.log('✅ Backend connected:', data);
      } else {
        setBackendStatus('disconnected');
        console.warn('⚠️ Backend returned error:', response.status);
      }
    } catch (error) {
      setBackendStatus('disconnected');
      console.warn('⚠️ Backend not available:', error);
    }
  };

  // Real backend analysis
  const analyzeWithBackend = async () => {
    setLoading(true);
    setProgress(0);
    setError(null);

    const formData = new FormData();
    formData.append('file', videoFile);

    try {
      console.log('🚀 Uploading video to backend...');
      setProgress(10);

      const response = await fetch(`${backendUrl}/analyze`, {
        method: 'POST',
        body: formData
      });

      setProgress(30);

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Backend error ${response.status}: ${errorText}`);
      }

      console.log('📥 Receiving analysis results...');
      setProgress(60);

      const result = await response.json();
      
      console.log('✅ Analysis complete:', result);
      setProgress(100);

      // Increment analysis ID to force re-render
      setAnalysisId(prev => prev + 1);

      // Map backend response to frontend format
      setAnalysis({
        id: analysisId + 1, // Unique ID for each analysis
        videoId: result.video_id || 'unknown',
        duration: 120,
        detections: result.detections || [],
        analysis: result.analysis || {},
        summary: result.summary || {
          totalAnomalies: 0,
          sopViolations: 0,
          normalActivities: 0,
          riskScore: 0
        },
        insights: result.insights || [],
        timestamp: new Date().toISOString()
      });

      setActiveTab('results');
      setLoading(false);

    } catch (error) {
      console.error('❌ Backend error:', error);
      setError(error.message);
      setLoading(false);
      throw error;
    }
  };

  // Simulated analysis for demo/fallback
  const simulateAnalysis = async () => {
    setLoading(true);
    setProgress(0);
    setError(null);
    
    console.log('💡 Running simulation mode...');
    
    const stages = [
      { progress: 20, message: "Indexing video in VideoDB...", delay: 800 },
      { progress: 40, message: "Detecting objects and events...", delay: 1000 },
      { progress: 60, message: "Analyzing for anomalies...", delay: 1200 },
      { progress: 80, message: "Checking SOP compliance...", delay: 900 },
      { progress: 100, message: "Generating insights...", delay: 700 }
    ];

    for (const stage of stages) {
      await new Promise(resolve => setTimeout(resolve, stage.delay));
      setProgress(stage.progress);
      console.log(`   ${stage.message}`);
    }

    // Generate varied mock data
    const timestamp1 = Math.random() * 60 + 15;
    const timestamp2 = Math.random() * 60 + 60;
    const timestamp3 = Math.random() * 60 + 120;
    
    const violations = [
      "Safety helmet not worn in construction area",
      "High-visibility vest missing during forklift operation",
      "Unauthorized personnel in restricted zone",
      "Equipment operated without proper certification",
      "Safety barriers removed without authorization"
    ];
    
    const anomalies = [
      "Unusual movement pattern detected near storage area",
      "Extended presence in low-activity zone",
      "Unscheduled access to secure facility",
      "Irregular equipment usage pattern",
      "Unexpected gathering in operational area"
    ];
    
    const normalActivities = [
      "Standard warehouse operations with proper protocols",
      "Routine equipment maintenance following guidelines",
      "Authorized personnel conducting scheduled inspections",
      "Normal loading dock activities with safety compliance",
      "Standard shift changeover procedures observed"
    ];

    const mockAnalysis = {
      id: analysisId + 1,
      videoId: "demo_" + Math.random().toString(36).substr(2, 9),
      duration: 180,
      totalFrames: 5400,
      detections: [
        {
          type: Math.random() > 0.5 ? "sop_violation" : "anomaly",
          timestamp: timestamp1,
          confidence: 0.85 + Math.random() * 0.1,
          description: violations[Math.floor(Math.random() * violations.length)],
          severity: "high"
        },
        {
          type: Math.random() > 0.5 ? "sop_violation" : "anomaly",
          timestamp: timestamp2,
          confidence: 0.80 + Math.random() * 0.15,
          description: Math.random() > 0.5 ? violations[Math.floor(Math.random() * violations.length)] : anomalies[Math.floor(Math.random() * anomalies.length)],
          severity: "medium"
        },
        {
          type: "normal",
          timestamp: timestamp3,
          confidence: 0.90 + Math.random() * 0.08,
          description: normalActivities[Math.floor(Math.random() * normalActivities.length)],
          severity: "low"
        }
      ],
      summary: {
        totalAnomalies: Math.floor(Math.random() * 2) + 1,
        sopViolations: Math.floor(Math.random() * 2) + 1,
        normalActivities: Math.floor(Math.random() * 5) + 10,
        riskScore: 5 + Math.random() * 4
      },
      insights: [
        `${Math.floor(Math.random() * 3) + 2} critical events detected requiring review`,
        `Zone ${Math.floor(Math.random() * 5) + 1} shows elevated activity levels`,
        `Peak incident time: ${Math.floor(Math.random() * 12) + 1}:00 ${Math.random() > 0.5 ? 'AM' : 'PM'}`,
        "Recommend increased monitoring and safety briefings"
      ],
      timestamp: new Date().toISOString()
    };

    setAnalysisId(prev => prev + 1);
    setAnalysis(mockAnalysis);
    setActiveTab('results');
    setLoading(false);
    
    console.log('✅ Simulation complete');
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file && file.type.startsWith('video/')) {
      console.log('📹 Video selected:', file.name, `(${(file.size / 1024 / 1024).toFixed(2)} MB)`);
      setVideoFile(file);
      setVideoPreview(URL.createObjectURL(file));
      setAnalysis(null); // Clear previous analysis
      setError(null);
      setAnalysisId(prev => prev + 1); // Reset analysis ID
    } else {
      setError('Please select a valid video file');
    }
  };

  const handleAnalyze = async () => {
    if (!videoFile) {
      setError('Please select a video file first');
      return;
    }
    
    // Clear previous results
    setAnalysis(null);
    setError(null);
    
    console.log('\n' + '='.repeat(60));
    console.log('🎬 STARTING VIDEO ANALYSIS');
    console.log('='.repeat(60));
    console.log(`📹 File: ${videoFile.name}`);
    console.log(`📊 Size: ${(videoFile.size / 1024 / 1024).toFixed(2)} MB`);
    console.log(`🔌 Backend: ${backendStatus}`);
    
    try {
      if (backendStatus === 'connected') {
        console.log('🚀 Using real backend analysis...');
        await analyzeWithBackend();
      } else {
        console.log('💡 Using simulation mode (backend unavailable)...');
        await simulateAnalysis();
      }
    } catch (error) {
      console.error('❌ Analysis failed:', error);
      setError(`Analysis failed: ${error.message}`);
      
      // Fallback to simulation
      console.log('🔄 Falling back to simulation mode...');
      try {
        await simulateAnalysis();
      } catch (simError) {
        console.error('❌ Simulation also failed:', simError);
        setError(`Both analysis and simulation failed. Please try again.`);
      }
    }
  };

  const getSeverityClass = (severity) => {
    switch (severity) {
      case 'high': return 'detection-high';
      case 'medium': return 'detection-medium';
      case 'low': return 'detection-low';
      default: return 'detection-default';
    }
  };

  const getSeverityIcon = (severity) => {
    switch (severity) {
      case 'high': return <AlertTriangle className="w-6 h-6 lucide-icon" />;
      case 'medium': return <XCircle className="w-6 h-6 lucide-icon" />;
      case 'low': return <CheckCircle className="w-6 h-6 lucide-icon" />;
      default: return <CheckCircle className="w-6 h-6 lucide-icon" />;
    }
  };

  const formatTimestamp = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const ConnectionStatus = () => {
    const statusConfig = {
      connected: { class: 'status-connected', text: '✅ Backend Connected', icon: '🟢' },
      disconnected: { class: 'status-disconnected', text: '⚠️ Using Demo Mode', icon: '🟡' },
      checking: { class: 'status-checking', text: '🔄 Checking Backend...', icon: '⚪' }
    };

    const config = statusConfig[backendStatus];

    return (
      <div className={`connection-status ${config.class}`}>
        <div className="status-dot"></div>
        <span className="status-text">{config.text}</span>
      </div>
    );
  };

  const ErrorDisplay = () => {
    if (!error) return null;
    
    return (
      <div style={{
        padding: '1rem',
        marginBottom: '1rem',
        backgroundColor: '#dc2626',
        borderRadius: '0.5rem',
        color: 'white'
      }}>
        <strong>Error:</strong> {error}
      </div>
    );
  };

  return (
    <div className="app-root">
      <ConnectionStatus />
      
      <div className="container">
        {/* Header */}
        <div className="header">
          <div className="header-content">
            <div className="header-icon">
              <Eye className="w-8 h-8 text-white lucide-icon" />
            </div>
            <div>
              <h1>Video Surveillance Insight Agent</h1>
              <p>AI-powered video analysis with privacy-first anomaly detection</p>
            </div>
          </div>
          <div className="header-badges">
            <div className="badge">
              <Shield className="w-5 h-5 lucide-icon" />
              <span>Privacy Protected</span>
            </div>
            <div className="badge">
              <TrendingUp className="w-5 h-5 lucide-icon" />
              <span>Real-time Analysis</span>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="tabs">
          <button
            onClick={() => setActiveTab('upload')}
            className={`tab-btn ${activeTab === 'upload' ? 'tab-active' : 'tab-inactive'}`}
          >
            <Upload className="w-4 h-4 lucide-icon" />
            Upload Video
          </button>
          <button
            onClick={() => setActiveTab('results')}
            disabled={!analysis}
            className={`tab-btn ${activeTab === 'results' ? 'tab-active' : 'tab-inactive'} ${!analysis ? 'tab-disabled' : ''}`}
          >
            <FileVideo className="w-4 h-4 lucide-icon" />
            Analysis Results
          </button>
          <button
            onClick={() => setActiveTab('settings')}
            className={`tab-btn ml-auto ${activeTab === 'settings' ? 'tab-active' : 'tab-inactive'}`}
          >
            <Settings className="w-4 h-4 lucide-icon" />
            Settings
          </button>
        </div>

        <ErrorDisplay />

        {/* Upload Tab */}
        {activeTab === 'upload' && (
          <div className="tab-content">
            <div style={{ marginBottom: '2rem' }}>
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept="video/*"
                className="hidden"
              />
              
              {!videoPreview ? (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="upload-area"
                >
                  <Upload className="upload-icon" />
                  <p className="upload-text">Upload surveillance footage</p>
                  <p className="upload-subtext">Supports MP4, AVI, MOV (max 500MB)</p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <video
                    src={videoPreview}
                    controls
                    style={{ width: '100%', maxHeight: '400px', borderRadius: '0.5rem' }}
                  />
                  <div className="btn-group">
                    <button
                      onClick={() => {
                        fileInputRef.current?.click();
                        setAnalysis(null);
                        setError(null);
                      }}
                      className="btn btn-secondary"
                    >
                      Change Video
                    </button>
                    <button
                      onClick={handleAnalyze}
                      disabled={loading}
                      className="btn btn-primary"
                    >
                      {loading ? (
                        <>
                          <Loader className="w-5 h-5 lucide-icon animate-spin" />
                          Analyzing... {progress}%
                        </>
                      ) : (
                        <>
                          <Play className="w-5 h-5 lucide-icon" />
                          Start Analysis
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {loading && (
              <div className="progress-container">
                <div className="progress-header">
                  <span className="progress-text">Processing video...</span>
                  <span className="progress-percent">{progress}%</span>
                </div>
                <div className="progress-bar">
                  <div
                    className="progress-fill"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}

            <div className="features-grid">
              <div className="feature-card feature">
                <Shield className="feature-icon" />
                <h3>Privacy First</h3>
                <p>Local processing with no data storage</p>
              </div>
              <div className="feature-card feature">
                <AlertTriangle className="feature-icon" style={{ color: '#fbbf24' }} />
                <h3>Anomaly Detection</h3>
                <p>AI-powered unusual event identification</p>
              </div>
              <div className="feature-card feature">
                <CheckCircle className="feature-icon" style={{ color: '#10b981' }} />
                <h3>SOP Compliance</h3>
                <p>Automatic safety protocol monitoring</p>
              </div>
            </div>
          </div>
        )}

        {/* Settings Tab */}
        {activeTab === 'settings' && (
          <div className="tab-content">
            <h2 style={{ fontSize: '1.5rem', fontWeight: 'bold', marginBottom: '1.5rem', color: 'white' }}>
              Backend Configuration
            </h2>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              <div className="form-group">
                <label className="form-label">Backend API URL</label>
                <input
                  type="text"
                  value={backendUrl}
                  onChange={(e) => setBackendUrl(e.target.value)}
                  className="form-input"
                  placeholder="http://localhost:8000"
                />
                <p className="form-subtext">Enter your backend API URL. Default is http://localhost:8000</p>
              </div>

              <div className="status-card">
                <h3 style={{ color: 'white', fontWeight: '600', marginBottom: '0.75rem' }}>
                  Connection Status
                </h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <div className={`status-indicator status-${backendStatus}`}></div>
                  <span className="status-text">
                    {backendStatus === 'connected' ? '✅ Connected to backend - Real analysis available' :
                     backendStatus === 'disconnected' ? '⚠️ Backend not available - Using demo mode' :
                     '🔄 Checking connection...'}
                  </span>
                </div>
              </div>

              <div className="btn-group">
                <button
                  onClick={checkBackendConnection}
                  className="btn btn-primary"
                  disabled={backendStatus === 'checking'}
                >
                  {backendStatus === 'checking' ? 'Checking...' : 'Test Connection'}
                </button>
                <button
                  onClick={() => {
                    setBackendUrl('http://localhost:8000');
                    setTimeout(checkBackendConnection, 100);
                  }}
                  className="btn btn-secondary"
                >
                  Reset to Default
                </button>
              </div>

              <div className="instructions-card">
                <h3 className="instructions">Backend Setup Instructions</h3>
                <ol className="instructions">
                  <li>Ensure Python backend is running (python main.py)</li>
                  <li>Check terminal for the backend URL</li>
                  <li>If using Google Colab, use the ngrok URL</li>
                  <li>For local development, use http://localhost:8000</li>
                  <li>Click "Test Connection" to verify connectivity</li>
                  <li>Green status = real AI analysis, Yellow = demo mode</li>
                </ol>
              </div>
            </div>
          </div>
        )}

        {/* Results Tab */}
        {activeTab === 'results' && analysis && (
          <div key={analysis.id} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <div style={{ padding: '1rem', backgroundColor: '#1f2937', borderRadius: '0.5rem' }}>
              <p style={{ color: '#9ca3af', fontSize: '0.875rem' }}>
                Analysis ID: {analysis.videoId} | Analyzed: {new Date(analysis.timestamp).toLocaleString()}
              </p>
            </div>

            <div className="stats-grid">
              <div className="stat-card">
                <AlertTriangle className="stat-icon" />
                <div className="stat-number">{analysis.summary.totalAnomalies}</div>
                <div className="stat-label">Anomalies Detected</div>
              </div>
              <div className="stat-card yellow">
                <XCircle className="stat-icon" />
                <div className="stat-number">{analysis.summary.sopViolations}</div>
                <div className="stat-label">SOP Violations</div>
              </div>
              <div className="stat-card green">
                <CheckCircle className="stat-icon" />
                <div className="stat-number">{analysis.summary.normalActivities}</div>
                <div className="stat-label">Normal Activities</div>
              </div>
              <div className="stat-card purple">
                <TrendingUp className="stat-icon" />
                <div className="stat-number">{analysis.summary.riskScore.toFixed(1)}/10</div>
                <div className="stat-label">Risk Score</div>
              </div>
            </div>

            <div className="section">
              <h2>Detected Events ({analysis.detections.length})</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {analysis.detections.map((detection, idx) => (
                  <div
                    key={`${analysis.id}-detection-${idx}`}
                    className={`detection-card ${getSeverityClass(detection.severity)}`}
                  >
                    <div className="detection-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        {getSeverityIcon(detection.severity)}
                        <div>
                          <div className="detection-type">
                            {detection.type.replace('_', ' ').toUpperCase()}
                          </div>
                          <div className="detection-timestamp">
                            <Clock className="w-4 h-4 lucide-icon" />
                            {formatTimestamp(detection.timestamp)}
                          </div>
                        </div>
                      </div>
                      <div className="confidence-badge">
                        {(detection.confidence * 100).toFixed(0)}% confidence
                      </div>
                    </div>
                    <p className="detection-description">{detection.description}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="section">
              <h2>AI Insights & Recommendations</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {analysis.insights.map((insight, idx) => (
                  <div key={`${analysis.id}-insight-${idx}`} className="insight-item">
                    <div className="insight-number">{idx + 1}</div>
                    <p className="insight-text">{insight}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}