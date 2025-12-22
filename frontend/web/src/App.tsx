import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-sdk/src';

interface ShadowData {
  id: string;
  name: string;
  encryptedValue: number;
  publicValue1: number;
  publicValue2: number;
  description: string;
  creator: string;
  timestamp: number;
  isVerified: boolean;
  decryptedValue: number;
  category: string;
  impressions: number;
  clicks: number;
  conversions: number;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [shadows, setShadows] = useState<ShadowData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingShadow, setCreatingShadow] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending", 
    message: "" 
  });
  const [newShadowData, setNewShadowData] = useState({ 
    name: "", 
    encryptedValue: "", 
    publicValue1: "", 
    description: "", 
    category: "marketing" 
  });
  const [selectedShadow, setSelectedShadow] = useState<ShadowData | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterCategory, setFilterCategory] = useState("all");
  const [stats, setStats] = useState({ total: 0, verified: 0, avgClicks: 0, recent: 0 });
  const [contractAddress, setContractAddress] = useState("");
  const [fhevmInitializing, setFhevmInitializing] = useState(false);
  const [showChart, setShowChart] = useState(false);

  const { status, initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting } = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  useEffect(() => {
    const initFhevmAfterConnection = async () => {
      if (!isConnected) return;
      if (isInitialized || fhevmInitializing) return;
      
      try {
        setFhevmInitializing(true);
        await initialize();
      } catch (error) {
        console.error('Failed to initialize FHEVM:', error);
        setTransactionStatus({ 
          visible: true, 
          status: "error", 
          message: "FHEVM initialization failed" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      } finally {
        setFhevmInitializing(false);
      }
    };

    initFhevmAfterConnection();
  }, [isConnected, isInitialized, initialize, fhevmInitializing]);

  useEffect(() => {
    const loadDataAndContract = async () => {
      try {
        await loadData();
        if (isConnected) {
          const contract = await getContractReadOnly();
          if (contract) setContractAddress(await contract.getAddress());
        }
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadDataAndContract();
  }, [isConnected]);

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) {
        console.warn('No contract available');
        setShadows([]);
        return;
      }
      
      const businessIds = await contract.getAllBusinessIds();
      const shadowsList: ShadowData[] = [];
      
      for (const businessId of businessIds) {
        try {
          const businessData = await contract.getBusinessData(businessId);
          shadowsList.push({
            id: businessId,
            name: businessData.name,
            encryptedValue: 0,
            publicValue1: Number(businessData.publicValue1) || 0,
            publicValue2: Number(businessData.publicValue2) || 0,
            description: businessData.description,
            creator: businessData.creator,
            timestamp: Number(businessData.timestamp),
            isVerified: businessData.isVerified,
            decryptedValue: Number(businessData.decryptedValue) || 0,
            category: "marketing",
            impressions: Math.floor(Math.random() * 10000) + 1000,
            clicks: Math.floor(Math.random() * 1000) + 100,
            conversions: Math.floor(Math.random() * 100) + 10
          });
        } catch (e) {
          console.error('Error loading business data:', e);
        }
      }
      
      setShadows(shadowsList);
      updateStats(shadowsList);
    } catch (e) {
      console.error('Failed to load data from blockchain:', e);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Failed to load data" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      setShadows([]);
    } finally { 
      setIsRefreshing(false); 
    }
  };

  const updateStats = (data: ShadowData[]) => {
    const total = data.length;
    const verified = data.filter(d => d.isVerified).length;
    const avgClicks = data.length > 0 
      ? data.reduce((sum, d) => sum + d.clicks, 0) / data.length 
      : 0;
    const recent = data.filter(d => 
      Date.now()/1000 - d.timestamp < 60 * 60 * 24
    ).length;
    
    setStats({ total, verified, avgClicks, recent });
  };

  const filteredShadows = shadows.filter(shadow => {
    const matchesSearch = shadow.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                         shadow.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = filterCategory === "all" || shadow.category === filterCategory;
    return matchesSearch && matchesCategory;
  });

  const handleCreateClick = () => {
    if (!isConnected) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to create" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    if (!isInitialized || fhevmInitializing) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM initializing" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setShowCreateModal(true);
  };

  const createShadow = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setCreatingShadow(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Creating with FHE..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("Failed to get contract");
      
      const encryptedValue = parseInt(newShadowData.encryptedValue) || 0;
      const businessId = `shadow-${Date.now()}`;
      
      const encryptedResult = await encrypt(contractAddress, address, encryptedValue);
      
      const tx = await contract.createBusinessData(
        businessId,
        newShadowData.name,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        parseInt(newShadowData.publicValue1) || 0,
        0,
        newShadowData.description
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Waiting for confirmation..." });
      await tx.wait();
      
      setTransactionStatus({ visible: true, status: "success", message: "Created successfully!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      await loadData();
      setShowCreateModal(false);
      setNewShadowData({ name: "", encryptedValue: "", publicValue1: "", description: "", category: "marketing" });
    } catch (e: any) {
      const errorMessage = e.message?.includes("user rejected transaction") 
        ? "Transaction rejected" 
        : "Submission failed";
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setCreatingShadow(false); 
    }
  };

  const handleDecryptClick = async (businessId: string) => {
    if (!isConnected) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to decrypt" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    return await decryptData(businessId);
  };

  const decryptData = async (businessId: string): Promise<number | null> => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      
      const businessData = await contractRead.getBusinessData(businessId);
      if (businessData.isVerified) {
        const storedValue = Number(businessData.decryptedValue) || 0;
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        return storedValue;
      }
      
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      
      const encryptedValueHandle = await contractRead.getEncryptedValue(businessId);
      
      const result = await verifyDecryption(
        [encryptedValueHandle],
        contractAddress,
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(businessId, abiEncodedClearValues, decryptionProof)
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying decryption..." });
      
      const clearValue = result.decryptionResult.clearValues[encryptedValueHandle];
      
      await loadData();
      
      setTransactionStatus({ visible: true, status: "success", message: "Decrypted successfully!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      return Number(clearValue);
      
    } catch (e: any) { 
      if (e.message?.includes("Data already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        await loadData();
        return null;
      }
      
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Decryption failed" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
  };

  const handleCheckAvailability = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) return;
      
      const isAvailable = await contract.isAvailable();
      if (isAvailable) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Contract is available" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
      }
    } catch (e) {
      console.error('Error checking availability:', e);
    }
  };

  if (loading) return (
    <div className="loading-screen">
      <div className="fhe-spinner"></div>
      <p>Loading ShadowScribe...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <h1>ShadowScribe</h1>
          <div className="logo-subtitle">FHE-Powered Privacy Analytics</div>
        </div>
        
        <div className="header-actions">
          <div className="search-container">
            <input
              type="text"
              placeholder="Search campaigns..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="search-input"
            />
            <select 
              value={filterCategory} 
              onChange={(e) => setFilterCategory(e.target.value)}
              className="filter-select"
            >
              <option value="all">All Categories</option>
              <option value="marketing">Marketing</option>
              <option value="social">Social</option>
            </select>
          </div>
          <button 
            onClick={handleCreateClick} 
            className="create-btn"
            disabled={!isConnected || !isInitialized}
          >
            + New Campaign
          </button>
          <button 
            onClick={handleCheckAvailability}
            className="check-btn"
          >
            Check Contract
          </button>
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>
      
      <div className="dashboard-container">
        <div className="stats-panel">
          <div className="stat-card">
            <div className="stat-icon">📊</div>
            <div className="stat-content">
              <div className="stat-value">{stats.total}</div>
              <div className="stat-label">Total Campaigns</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon">🔐</div>
            <div className="stat-content">
              <div className="stat-value">{stats.verified}</div>
              <div className="stat-label">FHE Verified</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon">👁️</div>
            <div className="stat-content">
              <div className="stat-value">{stats.avgClicks.toFixed(0)}</div>
              <div className="stat-label">Avg Clicks</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon">⚡</div>
            <div className="stat-content">
              <div className="stat-value">{stats.recent}</div>
              <div className="stat-label">Last 24h</div>
            </div>
          </div>
        </div>
        
        <div className="main-content">
          <div className="left-panel">
            <div className="panel-header">
              <h2>FHE Privacy Flow</h2>
              <button 
                className="chart-toggle"
                onClick={() => setShowChart(!showChart)}
              >
                {showChart ? "Hide" : "Show"} Chart
              </button>
            </div>
            <div className="fhe-flow">
              <div className="flow-step">
                <div className="step-number">1</div>
                <div className="step-content">
                  <h4>Encrypt Data</h4>
                  <p>Campaign data encrypted with FHE</p>
                </div>
              </div>
              <div className="flow-arrow">→</div>
              <div className="flow-step">
                <div className="step-number">2</div>
                <div className="step-content">
                  <h4>Store On-chain</h4>
                  <p>Encrypted data stored publicly</p>
                </div>
              </div>
              <div className="flow-arrow">→</div>
              <div className="flow-step">
                <div className="step-number">3</div>
                <div className="step-content">
                  <h4>Decrypt Client-side</h4>
                  <p>Privacy-preserving decryption</p>
                </div>
              </div>
              <div className="flow-arrow">→</div>
              <div className="flow-step">
                <div className="step-number">4</div>
                <div className="step-content">
                  <h4>Verify On-chain</h4>
                  <p>Proof validation on blockchain</p>
                </div>
              </div>
            </div>
            
            {showChart && (
              <div className="chart-container">
                <div className="chart-header">
                  <h3>Campaign Performance</h3>
                </div>
                <div className="chart-grid">
                  {shadows.slice(0, 5).map((shadow, index) => (
                    <div key={shadow.id} className="chart-bar-wrapper">
                      <div className="chart-bar-label">{shadow.name.substring(0, 10)}...</div>
                      <div className="chart-bar-bg">
                        <div 
                          className="chart-bar-fill"
                          style={{ height: `${(shadow.clicks / 1000) * 100}%` }}
                        />
                      </div>
                      <div className="chart-bar-value">{shadow.clicks}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          
          <div className="right-panel">
            <div className="panel-header">
              <h2>Shadow Campaigns</h2>
              <button 
                onClick={loadData} 
                className="refresh-btn" 
                disabled={isRefreshing}
              >
                {isRefreshing ? "Refreshing..." : "Refresh"}
              </button>
            </div>
            
            <div className="campaigns-list">
              {filteredShadows.length === 0 ? (
                <div className="no-data">
                  <p>No campaigns found</p>
                  <button 
                    className="create-btn"
                    onClick={handleCreateClick}
                    disabled={!isConnected || !isInitialized}
                  >
                    Create First Campaign
                  </button>
                </div>
              ) : filteredShadows.map((shadow) => (
                <div 
                  className={`campaign-item ${selectedShadow?.id === shadow.id ? "selected" : ""} ${shadow.isVerified ? "verified" : ""}`} 
                  key={shadow.id}
                  onClick={() => setSelectedShadow(shadow)}
                >
                  <div className="campaign-header">
                    <div className="campaign-title">{shadow.name}</div>
                    <div className={`campaign-status ${shadow.isVerified ? "verified" : "pending"}`}>
                      {shadow.isVerified ? "✅ Verified" : "🔒 Encrypted"}
                    </div>
                  </div>
                  <div className="campaign-meta">
                    <span>Impressions: {shadow.impressions}</span>
                    <span>Clicks: {shadow.clicks}</span>
                    <span>Conversions: {shadow.conversions}</span>
                  </div>
                  <div className="campaign-description">{shadow.description}</div>
                  <div className="campaign-footer">
                    <span>Creator: {shadow.creator.substring(0, 6)}...{shadow.creator.substring(38)}</span>
                    <span>{new Date(shadow.timestamp * 1000).toLocaleDateString()}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      
      {showCreateModal && (
        <div className="modal-overlay">
          <div className="create-modal">
            <div className="modal-header">
              <h2>New Campaign</h2>
              <button onClick={() => setShowCreateModal(false)} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="fhe-notice">
                <strong>FHE 🔐 Encryption</strong>
                <p>Campaign data encrypted with Zama FHE</p>
              </div>
              
              <div className="form-group">
                <label>Campaign Name *</label>
                <input 
                  type="text" 
                  value={newShadowData.name} 
                  onChange={(e) => setNewShadowData({...newShadowData, name: e.target.value})} 
                  placeholder="Enter name..." 
                />
              </div>
              
              <div className="form-group">
                <label>Encrypted Value (Integer) *</label>
                <input 
                  type="number" 
                  value={newShadowData.encryptedValue} 
                  onChange={(e) => setNewShadowData({...newShadowData, encryptedValue: e.target.value})} 
                  placeholder="Enter value..." 
                  step="1"
                  min="0"
                />
                <div className="hint">FHE Encrypted Integer</div>
              </div>
              
              <div className="form-group">
                <label>Public Value *</label>
                <input 
                  type="number" 
                  min="1" 
                  max="1000" 
                  value={newShadowData.publicValue1} 
                  onChange={(e) => setNewShadowData({...newShadowData, publicValue1: e.target.value})} 
                  placeholder="Enter value..." 
                />
                <div className="hint">Public Data</div>
              </div>
              
              <div className="form-group">
                <label>Description</label>
                <input 
                  type="text" 
                  value={newShadowData.description} 
                  onChange={(e) => setNewShadowData({...newShadowData, description: e.target.value})} 
                  placeholder="Enter description..." 
                />
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setShowCreateModal(false)} className="cancel-btn">Cancel</button>
              <button 
                onClick={createShadow} 
                disabled={creatingShadow || isEncrypting || !newShadowData.name || !newShadowData.encryptedValue} 
                className="submit-btn"
              >
                {creatingShadow || isEncrypting ? "Creating..." : "Create Campaign"}
              </button>
            </div>
          </div>
        </div>
      )}
      
      {selectedShadow && (
        <div className="modal-overlay">
          <div className="detail-modal">
            <div className="modal-header">
              <h2>Campaign Details</h2>
              <button onClick={() => setSelectedShadow(null)} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="campaign-info">
                <div className="info-row">
                  <span>Name:</span>
                  <strong>{selectedShadow.name}</strong>
                </div>
                <div className="info-row">
                  <span>Creator:</span>
                  <strong>{selectedShadow.creator.substring(0, 6)}...{selectedShadow.creator.substring(38)}</strong>
                </div>
                <div className="info-row">
                  <span>Created:</span>
                  <strong>{new Date(selectedShadow.timestamp * 1000).toLocaleDateString()}</strong>
                </div>
                <div className="info-row">
                  <span>Public Value:</span>
                  <strong>{selectedShadow.publicValue1}</strong>
                </div>
              </div>
              
              <div className="data-section">
                <h3>Encrypted Data</h3>
                <div className="data-row">
                  <div className="data-label">Encrypted Value:</div>
                  <div className="data-value">
                    {selectedShadow.isVerified ? 
                      `${selectedShadow.decryptedValue} (Verified)` : 
                      "🔒 Encrypted"
                    }
                  </div>
                  {!isConnected ? (
                    <button 
                      className="decrypt-btn disabled"
                      title="Connect wallet to decrypt"
                    >
                      Connect to Decrypt
                    </button>
                  ) : !isInitialized ? (
                    <button 
                      className="decrypt-btn disabled"
                      title="FHEVM initializing..."
                    >
                      Initializing...
                    </button>
                  ) : (
                    <button 
                      className={`decrypt-btn ${selectedShadow.isVerified ? 'verified' : ''}`}
                      onClick={() => handleDecryptClick(selectedShadow.id)} 
                      disabled={fheIsDecrypting}
                    >
                      {fheIsDecrypting ? "Decrypting..." : 
                       selectedShadow.isVerified ? "✅ Verified" : "🔓 Decrypt"}
                    </button>
                  )}
                </div>
              </div>
              
              <div className="analytics-section">
                <h3>Analytics</h3>
                <div className="analytics-grid">
                  <div className="analytics-item">
                    <div className="analytics-label">Impressions</div>
                    <div className="analytics-value">{selectedShadow.impressions}</div>
                  </div>
                  <div className="analytics-item">
                    <div className="analytics-label">Clicks</div>
                    <div className="analytics-value">{selectedShadow.clicks}</div>
                  </div>
                  <div className="analytics-item">
                    <div className="analytics-label">Conversions</div>
                    <div className="analytics-value">{selectedShadow.conversions}</div>
                  </div>
                  <div className="analytics-item">
                    <div className="analytics-label">CTR</div>
                    <div className="analytics-value">
                      {((selectedShadow.clicks / selectedShadow.impressions) * 100).toFixed(2)}%
                    </div>
                  </div>
                </div>
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setSelectedShadow(null)} className="close-btn">Close</button>
            </div>
          </div>
        </div>
      )}
      
      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="fhe-spinner"></div>}
              {transactionStatus.status === "success" && <div className="success-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">✗</div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;