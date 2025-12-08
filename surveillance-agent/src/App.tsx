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
  const fileInputRef = useRef(null);

  // Check backend connection on load
  useEffect(() => {
    checkBackendConnection();
  }, [backendUrl]);

  const checkBackendConnection = async () => {
    setBackendStatus('checking');
    try {
      const response = await fetch(`${backendUrl}/`, {
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      });
      
      if (response.ok) {
        const data = await response.json();
        setBackendStatus('connected');
        console.log(' Backend connected:', data);
      } else {
        setBackendStatus('disconnected');
        console.warn('⚠️ Backend returned error:', response.status);
      }
    } catch (error) {
      setBackendStatus('disconnected');
      console.warn('⚠️ Backend not available, will use simulation mode');
    }
  };

  // Real backend analysis
  const analyzeWithBackend = async () => {
    setLoading(true);
    setProgress(0);

    const formData = new FormData();
    formData.append('file', videoFile);

    try {
      setProgress(20);

      const response = await fetch(`${backendUrl}/analyze`, {
        method: 'POST',
        body: formData
      });

      setProgress(50);

      if (!response.ok) {
        throw new Error(`Backend error: ${response.status}`);
      }

      const result = await response.json();
      
      setProgress(100);

      // Map backend response to frontend format
      setAnalysis({
        videoId: result.video_id || 'unknown',
        duration: 120,
        detections: result.detections || [],
        summary: result.summary || {
          totalAnomalies: 0,
          sopViolations: 0,
          normalActivities: 0,
          riskScore: 0
        },
        insights: result.insights || []
      });

      setActiveTab('results');
      setLoading(false);

    } catch (error) {
      console.error('Backend error:', error);
      throw error;
    }
  };

  // Simulated analysis for demo/fallback
  const simulateAnalysis = async () => {
    setLoading(true);
    setProgress(0);
    
    const stages = [
      { progress: 20, message: "Indexing video in VideoDB..." },
      { progress: 40, message: "Detecting objects and events..." },
      { progress: 60, message: "Analyzing for anomalies..." },
      { progress: 80, message: "Checking SOP compliance..." },
      { progress: 100, message: "Generating insights..." }
    ];

    for (const stage of stages) {
      await new Promise(resolve => setTimeout(resolve, 1000));
      setProgress(stage.progress);
    }

    const mockAnalysis = {
      videoId: "demo_vid_" + Math.random().toString(36).substr(2, 9),
      duration: 120,
      totalFrames: 3600,
      detections: [
        {
          type: "anomaly",
          timestamp: 45.2,
          confidence: 0.89,
          description: "Unauthorized personnel detected in restricted zone",
          severity: "high"
        },
        {
          type: "sop_violation",
          timestamp: 78.5,
          confidence: 0.92,
          description: "Safety equipment not worn - missing hard hat",
          severity: "medium"
        },
        {
          type: "normal",
          timestamp: 105.1,
          confidence: 0.95,
          description: "Standard warehouse operations",
          severity: "low"
        }
      ],
      summary: {
        totalAnomalies: 1,
        sopViolations: 1,
        normalActivities: 12,
        riskScore: 7.5
      },
      insights: [
        "Zone 3 had the highest anomaly rate (2 incidents)",
        "Peak violation time: 2:30 PM - 3:00 PM",
        "Recommend additional training on safety protocols"
      ]
    };

    setAnalysis(mockAnalysis);
    setActiveTab('results');
    setLoading(false);
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file && file.type.startsWith('video/')) {
      setVideoFile(file);
      setVideoPreview(URL.createObjectURL(file));
      setAnalysis(null);
    }
  };

  const handleAnalyze = async () => {
    if (!videoFile) return;
    
    try {
      if (backendStatus === 'connected') {
        console.log('🚀 Analyzing with backend...');
        await analyzeWithBackend();
      } else {
        console.log('💡 Using simulation mode...');
        await simulateAnalysis();
      }
    } catch (error) {
      console.error('Analysis failed, falling back to simulation:', error);
      await simulateAnalysis();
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

  const ConnectionStatus = () => {
    const statusConfig = {
      connected: { class: 'status-connected', text: 'Backend Connected' },
      disconnected: { class: 'status-disconnected', text: 'Using Demo Mode' },
      checking: { class: 'status-checking', text: 'Checking Backend...' }
    };

    const config = statusConfig[backendStatus];

    return (
      <div className={`connection-status ${config.class}`}>
        <div className="status-dot"></div>
        <span className="status-text">{config.text}</span>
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
                  />
                  <div className="btn-group">
                    <button
                      onClick={() => fileInputRef.current?.click()}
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
                          Analyzing...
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
            <h2 style={{ fontSize: '1.5rem', fontWeight: 'bold', marginBottom: '1.5rem', color: 'white' }}>Backend Configuration</h2>
            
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
                <h3 style={{ color: 'white', fontWeight: '600', marginBottom: '0.75rem' }}>Connection Status</h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <div className={`status-indicator status-${backendStatus}`}></div>
                  <span className="status-text">
                    {backendStatus === 'connected' ? ' Connected to backend' :
                     backendStatus === 'disconnected' ? ' Backend not available (using demo mode)' :
                     '🔄 Checking connection...'}
                  </span>
                </div>
              </div>

              <div className="btn-group">
                <button
                  onClick={checkBackendConnection}
                  className="btn btn-primary"
                >
                  Test Connection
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
                  <li>Make sure your Python backend is running</li>
                  <li>Check the terminal for the backend URL</li>
                  <li>If using Google Colab, use the ngrok URL</li>
                  <li>If local, use http://localhost:8000</li>
                  <li>Click "Test Connection" to verify</li>
                </ol>
              </div>
            </div>
          </div>
        )}

        {/* Results Tab */}
        {activeTab === 'results' && analysis && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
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
                <div className="stat-number">{analysis.summary.riskScore}/10</div>
                <div className="stat-label">Risk Score</div>
              </div>
            </div>

            <div className="section">
              <h2>Detected Events</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {analysis.detections.map((detection, idx) => (
                  <div
                    key={idx}
                    className={`detection-card ${getSeverityClass(detection.severity)}`}
                  >
                    <div className="detection-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        {detection.severity === 'high' && <AlertTriangle className="w-6 h-6 lucide-icon" />}
                        {detection.severity === 'medium' && <XCircle className="w-6 h-6 lucide-icon" />}
                        {detection.severity === 'low' && <CheckCircle className="w-6 h-6 lucide-icon" />}
                        <div>
                          <div className="detection-type">{detection.type.replace('_', ' ').toUpperCase()}</div>
                          <div className="detection-timestamp">
                            <Clock className="w-4 h-4 lucide-icon" />
                            {Math.floor(detection.timestamp / 60)}:{(detection.timestamp % 60).toFixed(0).padStart(2, '0')}
                          </div>
                        </div>
                      </div>
                      <div className="confidence-badge">
                        {(detection.confidence * 100).toFixed(0)}% confidence
                      </div>
                    </div>
                    <p className="detection-description">{detection.description}</p>
                    <button className="btn btn-small">View Clip</button>
                  </div>
                ))}
              </div>
            </div>

            <div className="section">
              <h2>AI Insights & Recommendations</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {analysis.insights.map((insight, idx) => (
                  <div key={idx} className="insight-item">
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