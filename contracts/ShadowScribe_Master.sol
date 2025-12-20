pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract ShadowScribeMaster is ZamaEthereumConfig {
    
    struct AdData {
        string campaignName;                    
        euint32 encryptedClicks;        
        uint256 publicImpressions;          
        uint256 publicConversions;          
        string targetAudience;            
        address advertiser;               
        uint256 campaignStart;             
        uint32 decryptedClicks; 
        bool isVerified; 
    }
    

    mapping(string => AdData) public adData;
    
    string[] public campaignIds;
    
    event AdDataCreated(string indexed campaignId, address indexed advertiser);
    event DecryptionVerified(string indexed campaignId, uint32 decryptedClicks);
    
    constructor() ZamaEthereumConfig() {
    }
    
    function createAdData(
        string calldata campaignId,
        string calldata campaignName,
        externalEuint32 encryptedClicks,
        bytes calldata inputProof,
        uint256 publicImpressions,
        uint256 publicConversions,
        string calldata targetAudience
    ) external {
        require(bytes(adData[campaignId].campaignName).length == 0, "Ad data already exists");
        
        require(FHE.isInitialized(FHE.fromExternal(encryptedClicks, inputProof)), "Invalid encrypted input");
        
        adData[campaignId] = AdData({
            campaignName: campaignName,
            encryptedClicks: FHE.fromExternal(encryptedClicks, inputProof),
            publicImpressions: publicImpressions,
            publicConversions: publicConversions,
            targetAudience: targetAudience,
            advertiser: msg.sender,
            campaignStart: block.timestamp,
            decryptedClicks: 0,
            isVerified: false
        });
        
        FHE.allowThis(adData[campaignId].encryptedClicks);
        
        FHE.makePubliclyDecryptable(adData[campaignId].encryptedClicks);
        
        campaignIds.push(campaignId);
        
        emit AdDataCreated(campaignId, msg.sender);
    }
    
    function verifyDecryption(
        string calldata campaignId, 
        bytes memory abiEncodedClearValue,
        bytes memory decryptionProof
    ) external {
        require(bytes(adData[campaignId].campaignName).length > 0, "Ad data does not exist");
        require(!adData[campaignId].isVerified, "Data already verified");
        
        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(adData[campaignId].encryptedClicks);
        
        FHE.checkSignatures(cts, abiEncodedClearValue, decryptionProof);
        
        uint32 decodedValue = abi.decode(abiEncodedClearValue, (uint32));
        
        adData[campaignId].decryptedClicks = decodedValue;
        adData[campaignId].isVerified = true;
        
        emit DecryptionVerified(campaignId, decodedValue);
    }
    
    function getEncryptedClicks(string calldata campaignId) external view returns (euint32) {
        require(bytes(adData[campaignId].campaignName).length > 0, "Ad data does not exist");
        return adData[campaignId].encryptedClicks;
    }
    
    function getAdData(string calldata campaignId) external view returns (
        string memory campaignName,
        uint256 publicImpressions,
        uint256 publicConversions,
        string memory targetAudience,
        address advertiser,
        uint256 campaignStart,
        bool isVerified,
        uint32 decryptedClicks
    ) {
        require(bytes(adData[campaignId].campaignName).length > 0, "Ad data does not exist");
        AdData storage data = adData[campaignId];
        
        return (
            data.campaignName,
            data.publicImpressions,
            data.publicConversions,
            data.targetAudience,
            data.advertiser,
            data.campaignStart,
            data.isVerified,
            data.decryptedClicks
        );
    }
    
    function getAllCampaignIds() external view returns (string[] memory) {
        return campaignIds;
    }
    
    function isAvailable() public pure returns (bool) {
        return true;
    }
}