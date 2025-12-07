import React, { useState, useRef } from 'react';
import { Upload, Play, AlertTriangle, CheckCircle, XCircle, Loader, Eye, Shield, FileVideo, TrendingUp, Clock } from 'lucide-react';

export default function SurveillanceAgent() {
  const [videoFile, setVideoFile] = useState(null);
  const [videoPreview, setVideoPreview] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [activeTab, setActiveTab] = useState('upload');
  const fileInputRef = useRef(null);

  // Simulated analysis for demo purposes
  const simulateAnalysis = async () => {
    setLoading(true);
    setProgress(0);
    
    // Simulate processing stages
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

    // Simulated results
    const mockAnalysis = {
      videoId: "vid_" + Math.random().toString(36).substr(2, 9),
      duration: 120,
      totalFrames: 3600,
      detections: [
        {
          type: "anomaly",
          timestamp: 45.2,
          confidence: 0.89,
          description: "Unauthorized personnel detected in restricted zone",
          severity: "high",
          clipUrl: "#clip1"
        },
        {
          type: "sop_violation",
          timestamp: 78.5,
          confidence: 0.92,
          description: "Safety equipment not worn - missing hard hat",
          severity: "medium",
          clipUrl: "#clip2"
        },
        {
          type: "normal",
          timestamp: 105.1,
          confidence: 0.95,
          description: "Standard warehouse operations",
          severity: "low",
          clipUrl: "#clip3"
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

  const handleAnalyze = () => {
    if (videoFile) {
      simulateAnalysis();
    }
  };

  const getSeverityColor = (severity) => {
    switch (severity) {
      case 'high': return 'text-red-600 bg-red-50 border-red-200';
      case 'medium': return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      case 'low': return 'text-green-600 bg-green-50 border-green-200';
      default: return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-600 to-purple-600 rounded-2xl p-8 mb-6 shadow-2xl">
          <div className="flex items-center gap-4 mb-4">
            <div className="p-3 bg-white/10 rounded-xl backdrop-blur-sm">
              <Eye className="w-8 h-8 text-white" />
            </div>
            <div>
              <h1 className="text-4xl font-bold text-white mb-2">
                Video Surveillance Insight Agent
              </h1>
              <p className="text-blue-100">
                AI-powered video analysis with privacy-first anomaly detection
              </p>
            </div>
          </div>
          <div className="flex gap-4 mt-6">
            <div className="flex items-center gap-2 bg-white/10 px-4 py-2 rounded-lg backdrop-blur-sm">
              <Shield className="w-5 h-5 text-white" />
              <span className="text-white text-sm">Privacy Protected</span>
            </div>
            <div className="flex items-center gap-2 bg-white/10 px-4 py-2 rounded-lg backdrop-blur-sm">
              <TrendingUp className="w-5 h-5 text-white" />
              <span className="text-white text-sm">Real-time Analysis</span>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 mb-6">
          <button
            onClick={() => setActiveTab('upload')}
            className={`px-6 py-3 rounded-lg font-semibold transition-all ${
              activeTab === 'upload'
                ? 'bg-blue-600 text-white shadow-lg'
                : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
            }`}
          >
            <Upload className="w-4 h-4 inline mr-2" />
            Upload Video
          </button>
          <button
            onClick={() => setActiveTab('results')}
            disabled={!analysis}
            className={`px-6 py-3 rounded-lg font-semibold transition-all ${
              activeTab === 'results'
                ? 'bg-blue-600 text-white shadow-lg'
                : 'bg-slate-800 text-slate-400 hover:bg-slate-700 disabled:opacity-50'
            }`}
          >
            <FileVideo className="w-4 h-4 inline mr-2" />
            Analysis Results
          </button>
        </div>

        {/* Upload Tab */}
        {activeTab === 'upload' && (
          <div className="bg-slate-800 rounded-2xl p-8 shadow-xl">
            <div className="mb-8">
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
                  className="border-2 border-dashed border-slate-600 rounded-xl p-12 text-center cursor-pointer hover:border-blue-500 hover:bg-slate-700/50 transition-all"
                >
                  <Upload className="w-16 h-16 text-slate-500 mx-auto mb-4" />
                  <p className="text-xl text-slate-300 mb-2">
                    Upload surveillance footage
                  </p>
                  <p className="text-slate-500 text-sm">
                    Supports MP4, AVI, MOV (max 500MB)
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <video
                    src={videoPreview}
                    controls
                    className="w-full rounded-xl shadow-lg max-h-96"
                  />
                  <div className="flex gap-4">
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="flex-1 px-6 py-3 bg-slate-700 text-white rounded-lg hover:bg-slate-600 transition-all"
                    >
                      Change Video
                    </button>
                    <button
                      onClick={handleAnalyze}
                      disabled={loading}
                      className="flex-1 px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-lg hover:shadow-lg transition-all disabled:opacity-50 font-semibold"
                    >
                      {loading ? (
                        <>
                          <Loader className="w-5 h-5 inline mr-2 animate-spin" />
                          Analyzing...
                        </>
                      ) : (
                        <>
                          <Play className="w-5 h-5 inline mr-2" />
                          Start Analysis
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {loading && (
              <div className="bg-slate-700/50 rounded-xl p-6">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-slate-300 font-medium">
                    Processing video...
                  </span>
                  <span className="text-blue-400 font-bold">{progress}%</span>
                </div>
                <div className="w-full bg-slate-600 rounded-full h-3 overflow-hidden">
                  <div
                    className="bg-gradient-to-r from-blue-500 to-purple-500 h-full transition-all duration-500 rounded-full"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}

            {/* Features */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-8">
              <div className="bg-slate-700/50 p-6 rounded-xl">
                <Shield className="w-8 h-8 text-blue-400 mb-3" />
                <h3 className="text-white font-semibold mb-2">Privacy First</h3>
                <p className="text-slate-400 text-sm">
                  Local processing with no data storage
                </p>
              </div>
              <div className="bg-slate-700/50 p-6 rounded-xl">
                <AlertTriangle className="w-8 h-8 text-yellow-400 mb-3" />
                <h3 className="text-white font-semibold mb-2">Anomaly Detection</h3>
                <p className="text-slate-400 text-sm">
                  AI-powered unusual event identification
                </p>
              </div>
              <div className="bg-slate-700/50 p-6 rounded-xl">
                <CheckCircle className="w-8 h-8 text-green-400 mb-3" />
                <h3 className="text-white font-semibold mb-2">SOP Compliance</h3>
                <p className="text-slate-400 text-sm">
                  Automatic safety protocol monitoring
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Results Tab */}
        {activeTab === 'results' && analysis && (
          <div className="space-y-6">
            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-gradient-to-br from-red-600 to-red-700 rounded-xl p-6 text-white shadow-lg">
                <AlertTriangle className="w-8 h-8 mb-2 opacity-80" />
                <div className="text-3xl font-bold mb-1">
                  {analysis.summary.totalAnomalies}
                </div>
                <div className="text-red-100 text-sm">Anomalies Detected</div>
              </div>
              <div className="bg-gradient-to-br from-yellow-600 to-yellow-700 rounded-xl p-6 text-white shadow-lg">
                <XCircle className="w-8 h-8 mb-2 opacity-80" />
                <div className="text-3xl font-bold mb-1">
                  {analysis.summary.sopViolations}
                </div>
                <div className="text-yellow-100 text-sm">SOP Violations</div>
              </div>
              <div className="bg-gradient-to-br from-green-600 to-green-700 rounded-xl p-6 text-white shadow-lg">
                <CheckCircle className="w-8 h-8 mb-2 opacity-80" />
                <div className="text-3xl font-bold mb-1">
                  {analysis.summary.normalActivities}
                </div>
                <div className="text-green-100 text-sm">Normal Activities</div>
              </div>
              <div className="bg-gradient-to-br from-purple-600 to-purple-700 rounded-xl p-6 text-white shadow-lg">
                <TrendingUp className="w-8 h-8 mb-2 opacity-80" />
                <div className="text-3xl font-bold mb-1">
                  {analysis.summary.riskScore}/10
                </div>
                <div className="text-purple-100 text-sm">Risk Score</div>
              </div>
            </div>

            {/* Detections */}
            <div className="bg-slate-800 rounded-2xl p-6 shadow-xl">
              <h2 className="text-2xl font-bold text-white mb-6">
                Detected Events
              </h2>
              <div className="space-y-4">
                {analysis.detections.map((detection, idx) => (
                  <div
                    key={idx}
                    className={`border-2 rounded-xl p-5 ${getSeverityColor(detection.severity)}`}
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-3">
                        {detection.severity === 'high' && (
                          <AlertTriangle className="w-6 h-6" />
                        )}
                        {detection.severity === 'medium' && (
                          <XCircle className="w-6 h-6" />
                        )}
                        {detection.severity === 'low' && (
                          <CheckCircle className="w-6 h-6" />
                        )}
                        <div>
                          <div className="font-bold text-lg">
                            {detection.type.replace('_', ' ').toUpperCase()}
                          </div>
                          <div className="flex items-center gap-2 text-sm opacity-75">
                            <Clock className="w-4 h-4" />
                            {Math.floor(detection.timestamp / 60)}:
                            {(detection.timestamp % 60).toFixed(0).padStart(2, '0')}
                          </div>
                        </div>
                      </div>
                      <div className="text-sm font-semibold bg-white/20 px-3 py-1 rounded-full">
                        {(detection.confidence * 100).toFixed(0)}% confidence
                      </div>
                    </div>
                    <p className="text-base mb-3">{detection.description}</p>
                    <button className="px-4 py-2 bg-white/20 rounded-lg hover:bg-white/30 transition-all text-sm font-medium">
                      View Clip
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Insights */}
            <div className="bg-slate-800 rounded-2xl p-6 shadow-xl">
              <h2 className="text-2xl font-bold text-white mb-6">
                AI Insights & Recommendations
              </h2>
              <div className="space-y-3">
                {analysis.insights.map((insight, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-3 bg-slate-700/50 p-4 rounded-xl"
                  >
                    <div className="w-6 h-6 rounded-full bg-blue-600 flex items-center justify-center text-white text-sm font-bold flex-shrink-0">
                      {idx + 1}
                    </div>
                    <p className="text-slate-300">{insight}</p>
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