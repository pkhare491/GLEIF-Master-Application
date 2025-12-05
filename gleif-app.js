// GLEIF LEI Lookup Tool - JavaScript
// Pure frontend application - no backend required

// Global variables
let leiResults = [];
let nameSearchResults = [];
let selectedFile = null;

// Tab Management
function openTab(tabName) {
    // Hide all tab contents
    const tabContents = document.getElementsByClassName('tab-content');
    for (let content of tabContents) {
        content.classList.remove('active');
    }

    // Remove active class from all tabs
    const tabs = document.getElementsByClassName('tab');
    for (let tab of tabs) {
        tab.classList.remove('active');
    }

    // Show selected tab
    document.getElementById(tabName).classList.add('active');
    event.currentTarget.classList.add('active');
}

// Alert Functions
function showAlert(elementId, message, type) {
    const alert = document.getElementById(elementId);
    alert.className = `alert alert-${type} show`;
    alert.textContent = message;
    setTimeout(() => {
        alert.classList.remove('show');
    }, 5000);
}

// Progress Bar Functions
function updateProgress(progressId, fillId, textId, percent, text) {
    document.getElementById(progressId).style.display = 'block';
    document.getElementById(fillId).style.width = percent + '%';
    document.getElementById(fillId).textContent = Math.round(percent) + '%';
    document.getElementById(textId).textContent = text;
}

function hideProgress(progressId) {
    document.getElementById(progressId).style.display = 'none';
}

// ============================================================================
// TAB 1: LEI LOOKUP
// ============================================================================

async function lookupLEIs() {
    const input = document.getElementById('leiInput').value.trim();
    
    if (!input) {
        showAlert('leiAlert', 'Please enter at least one LEI code', 'error');
        return;
    }

    const leis = input.split('\n').map(lei => lei.trim()).filter(lei => lei);
    
    if (leis.length === 0) {
        showAlert('leiAlert', 'Please enter valid LEI codes', 'error');
        return;
    }

    leiResults = [];
    const tbody = document.getElementById('leiResultsBody');
    tbody.innerHTML = '';
    
    updateProgress('leiProgress', 'leiProgressFill', 'leiProgressText', 0, 'Starting lookup...');
    
    for (let i = 0; i < leis.length; i++) {
        const lei = leis[i];
        const progress = ((i + 1) / leis.length) * 100;
        updateProgress('leiProgress', 'leiProgressFill', 'leiProgressText', progress, `Processing ${i + 1} of ${leis.length}: ${lei}`);
        
        try {
            const result = await lookupSingleLEI(lei);
            leiResults.push(result);
            addLEIRow(result);
        } catch (error) {
            console.error(`Error looking up ${lei}:`, error);
            leiResults.push({
                lei: lei,
                entityName: 'Error',
                country: 'N/A',
                entityType: 'N/A',
                ultimateParentLEI: 'N/A',
                ultimateParentName: 'N/A',
                directParentLEI: 'N/A',
                directParentName: 'N/A',
                fundManagerLEI: 'N/A',
                fundManager: 'N/A',
                umbrellaFundLEI: 'N/A',
                umbrellaFund: 'N/A',
                status: 'Error: ' + error.message
            });
            addLEIRow(leiResults[leiResults.length - 1]);
        }
    }
    
    hideProgress('leiProgress');
    document.getElementById('leiResultsContainer').style.display = 'block';
    showAlert('leiAlert', `✅ Successfully processed ${leis.length} LEI codes`, 'success');
}

async function lookupSingleLEI(lei) {
    // Get entity data
    const entityData = await fetchEntityData(lei);
    
    // Get parent relationships
    const parentData = await fetchParentData(lei);
    
    // Get fund relationships if entity type is FUND
    let fundData = {
        fundManagerLEI: 'N/A',
        fundManager: 'N/A',
        umbrellaFundLEI: 'N/A',
        umbrellaFund: 'N/A'
    };
    
    if (entityData.entityType === 'FUND') {
        fundData = await fetchFundRelationships(lei);
    }
    
    return {
        lei: lei,
        entityName: entityData.entityName,
        country: entityData.country,
        entityType: entityData.entityType,
        ultimateParentLEI: parentData.ultimateParentLEI,
        ultimateParentName: parentData.ultimateParentName,
        directParentLEI: parentData.directParentLEI,
        directParentName: parentData.directParentName,
        fundManagerLEI: fundData.fundManagerLEI,
        fundManager: fundData.fundManager,
        umbrellaFundLEI: fundData.umbrellaFundLEI,
        umbrellaFund: fundData.umbrellaFund,
        status: 'Success'
    };
}

async function fetchEntityData(lei) {
    const url = `https://api.gleif.org/api/v1/lei-records/${lei}`;
    
    try {
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`API returned ${response.status}`);
        }
        
        const data = await response.json();
        const entity = data.data.attributes.entity;
        
        return {
            entityName: entity.legalName?.name || 'N/A',
            country: entity.legalAddress?.country || 'N/A',
            entityType: entity.category || 'GENERAL'
        };
    } catch (error) {
        return {
            entityName: 'Error',
            country: 'N/A',
            entityType: 'N/A'
        };
    }
}

async function fetchParentData(lei) {
    let result = {
        ultimateParentLEI: 'N/A',
        ultimateParentName: 'N/A',
        directParentLEI: 'N/A',
        directParentName: 'N/A'
    };
    
    // Get ultimate parent
    try {
        const url = `https://api.gleif.org/api/v1/lei-records/${lei}/ultimate-parent-relationship`;
        const response = await fetch(url);
        
        if (response.ok) {
            const data = await response.json();
            
            if (data.data && data.data.length > 0) {
                const relationship = data.data[0].attributes.relationship;
                const ultimateLEI = relationship.endNode?.id;
                
                if (ultimateLEI && ultimateLEI !== 'N/A') {
                    result.ultimateParentLEI = ultimateLEI;
                    
                    // Fetch ultimate parent name
                    const nameData = await fetchEntityData(ultimateLEI);
                    result.ultimateParentName = nameData.entityName;
                }
            }
        }
    } catch (error) {
        console.error('Error fetching ultimate parent:', error);
    }
    
    // Get direct parent
    try {
        const url = `https://api.gleif.org/api/v1/lei-records/${lei}/direct-parent-relationship`;
        const response = await fetch(url);
        
        if (response.ok) {
            const data = await response.json();
            
            if (data.data && data.data.length > 0) {
                const relationship = data.data[0].attributes.relationship;
                const directLEI = relationship.endNode?.id;
                
                if (directLEI && directLEI !== 'N/A') {
                    result.directParentLEI = directLEI;
                    
                    // Fetch direct parent name
                    const nameData = await fetchEntityData(directLEI);
                    result.directParentName = nameData.entityName;
                }
            }
        }
    } catch (error) {
        console.error('Error fetching direct parent:', error);
    }
    
    return result;
}

async function fetchFundRelationships(lei) {
    let result = {
        fundManagerLEI: 'N/A',
        fundManager: 'N/A',
        umbrellaFundLEI: 'N/A',
        umbrellaFund: 'N/A'
    };
    
    try {
        const url = `https://api.gleif.org/api/v1/lei-records/${lei}`;
        const response = await fetch(url);
        
        if (response.ok) {
            const data = await response.json();
            const relationships = data.data.relationships || {};
            
            // Try fund-manager endpoint
            if (relationships['fund-manager']) {
                const fundManagerUrl = relationships['fund-manager'].links?.['lei-record'];
                
                if (fundManagerUrl) {
                    try {
                        const mgrResponse = await fetch(fundManagerUrl);
                        
                        if (mgrResponse.ok) {
                            const mgrData = await mgrResponse.json();
                            result.fundManagerLEI = mgrData.data.attributes.lei || 'N/A';
                            result.fundManager = mgrData.data.attributes.entity.legalName?.name || 'N/A';
                        }
                    } catch (error) {
                        console.error('Error fetching fund manager:', error);
                    }
                }
            }
            
            // Fallback: Try to extract from C/O address
            if (result.fundManager === 'N/A') {
                const entity = data.data.attributes.entity;
                const addressLines = entity.legalAddress?.addressLines || [];
                
                for (let line of addressLines) {
                    if (line.startsWith('C/O ')) {
                        result.fundManager = line.substring(4).trim();
                        break;
                    }
                }
            }
            
            // Try to get umbrella fund from associated entity
            const entity = data.data.attributes.entity;
            if (entity.associatedEntity?.lei) {
                result.umbrellaFundLEI = entity.associatedEntity.lei;
                result.umbrellaFund = entity.associatedEntity.name || 'N/A';
            }
        }
    } catch (error) {
        console.error('Error fetching fund relationships:', error);
    }
    
    return result;
}

function addLEIRow(result) {
    const tbody = document.getElementById('leiResultsBody');
    const row = tbody.insertRow();
    
    row.insertCell(0).textContent = result.lei;
    row.insertCell(1).textContent = result.entityName;
    row.insertCell(2).textContent = result.country;
    row.insertCell(3).textContent = result.entityType;
    row.insertCell(4).textContent = result.ultimateParentLEI;
    row.insertCell(5).textContent = result.ultimateParentName;
    row.insertCell(6).textContent = result.directParentLEI;
    row.insertCell(7).textContent = result.directParentName;
    row.insertCell(8).textContent = result.fundManagerLEI;
    row.insertCell(9).textContent = result.fundManager;
    row.insertCell(10).textContent = result.umbrellaFundLEI;
    row.insertCell(11).textContent = result.umbrellaFund;
    row.insertCell(12).textContent = result.status;
}

function clearLEILookup() {
    if (confirm('Clear all results and input?')) {
        document.getElementById('leiInput').value = '';
        document.getElementById('leiResultsBody').innerHTML = '';
        document.getElementById('leiResultsContainer').style.display = 'none';
        leiResults = [];
        hideProgress('leiProgress');
    }
}

// ============================================================================
// TAB 2: NAME SEARCH
// ============================================================================

async function searchByName() {
    const searchTerm = document.getElementById('nameSearchInput').value.trim();
    
    if (!searchTerm) {
        showAlert('nameAlert', 'Please enter an entity name to search', 'error');
        return;
    }
    
    const maxResults = document.getElementById('maxResults').value;
    
    nameSearchResults = [];
    const tbody = document.getElementById('nameResultsBody');
    tbody.innerHTML = '';
    
    updateProgress('nameProgress', 'nameProgressFill', 'nameProgressText', 10, `Searching for "${searchTerm}"...`);
    
    try {
        const url = `https://api.gleif.org/api/v1/lei-records?filter[entity.legalName]=${encodeURIComponent(searchTerm)}&page[size]=${maxResults}`;
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`API returned ${response.status}`);
        }
        
        updateProgress('nameProgress', 'nameProgressFill', 'nameProgressText', 50, 'Processing results...');
        
        const data = await response.json();
        const results = data.data || [];
        
        if (results.length === 0) {
            hideProgress('nameProgress');
            showAlert('nameAlert', `No entities found matching "${searchTerm}"`, 'info');
            return;
        }
        
        updateProgress('nameProgress', 'nameProgressFill', 'nameProgressText', 75, `Found ${results.length} entities...`);
        
        for (let record of results) {
            const attrs = record.attributes;
            const entity = attrs.entity;
            
            const otherNames = entity.otherNames || [];
            const otherNamesStr = otherNames.slice(0, 3).map(n => n.name).join(', ');
            const moreNames = otherNames.length > 3 ? ` (+${otherNames.length - 3} more)` : '';
            
            const result = {
                lei: attrs.lei || 'N/A',
                legalName: entity.legalName?.name || 'N/A',
                otherNames: otherNames.length > 0 ? otherNamesStr + moreNames : 'None',
                allOtherNames: otherNames.map(n => n.name),
                country: entity.legalAddress?.country || 'N/A',
                city: entity.legalAddress?.city || 'N/A',
                entityType: entity.category || 'N/A',
                status: entity.status || 'N/A'
            };
            
            nameSearchResults.push(result);
            addNameRow(result);
        }
        
        updateProgress('nameProgress', 'nameProgressFill', 'nameProgressText', 100, `✅ Found ${results.length} entities`);
        setTimeout(() => hideProgress('nameProgress'), 2000);
        
        document.getElementById('nameResultsContainer').style.display = 'block';
        showAlert('nameAlert', `✅ Found ${results.length} entities matching "${searchTerm}"`, 'success');
        
    } catch (error) {
        hideProgress('nameProgress');
        showAlert('nameAlert', `Error: ${error.message}`, 'error');
    }
}

function addNameRow(result) {
    const tbody = document.getElementById('nameResultsBody');
    const row = tbody.insertRow();
    
    row.insertCell(0).textContent = result.lei;
    row.insertCell(1).textContent = result.legalName;
    row.insertCell(2).textContent = result.otherNames;
    row.insertCell(3).textContent = result.country;
    row.insertCell(4).textContent = result.city;
    row.insertCell(5).textContent = result.entityType;
    row.insertCell(6).textContent = result.status;
}

function clearNameSearch() {
    if (confirm('Clear all search results?')) {
        document.getElementById('nameSearchInput').value = '';
        document.getElementById('nameResultsBody').innerHTML = '';
        document.getElementById('nameResultsContainer').style.display = 'none';
        nameSearchResults = [];
        hideProgress('nameProgress');
    }
}

// ============================================================================
// TAB 3: BULK DOWNLOAD
// ============================================================================

async function fetchDownloadLinks() {
    const spinner = document.getElementById('downloadSpinner');
    const linksContainer = document.getElementById('downloadLinks');
    
    spinner.classList.add('show');
    linksContainer.innerHTML = '';
    
    try {
        const response = await fetch('https://goldencopy.gleif.org/api/v2/golden-copies/publishes/latest');
        
        if (!response.ok) {
            throw new Error(`API returned ${response.status}`);
        }
        
        const data = await response.json();
        
        // LEI Data
        const leiData = data.data.lei2.full_file.json;
        const leiCard = createDownloadCard(
            '📊 LEI Data',
            leiData.url,
            `${leiData.record_count.toLocaleString()} records`,
            leiData.size_human_readable,
            'Download complete LEI entity data'
        );
        linksContainer.appendChild(leiCard);
        
        // Relationship Data
        const rrData = data.data.rr.full_file.json;
        const rrCard = createDownloadCard(
            '🔗 Relationship Data',
            rrData.url,
            `${rrData.record_count.toLocaleString()} records`,
            rrData.size_human_readable,
            'Download parent-child relationships'
        );
        linksContainer.appendChild(rrCard);
        
        spinner.classList.remove('show');
        showAlert('downloadAlert', '✅ Download links fetched successfully', 'success');
        
    } catch (error) {
        spinner.classList.remove('show');
        showAlert('downloadAlert', `Error: ${error.message}`, 'error');
    }
}

function createDownloadCard(title, url, records, size, description) {
    const card = document.createElement('div');
    card.className = 'download-card';
    
    card.innerHTML = `
        <h4>${title}</h4>
        <p>${description}</p>
        <p><strong>Records:</strong> ${records}</p>
        <p><strong>Size:</strong> ${size}</p>
        <button class="btn btn-primary" onclick="window.open('${url}', '_blank')" style="margin-top: 10px;">
            ⬇️ Download
        </button>
    `;
    
    return card;
}

// File Upload
document.getElementById('fileUploadArea').addEventListener('dragover', (e) => {
    e.preventDefault();
    e.currentTarget.classList.add('dragover');
});

document.getElementById('fileUploadArea').addEventListener('dragleave', (e) => {
    e.currentTarget.classList.remove('dragover');
});

document.getElementById('fileUploadArea').addEventListener('drop', (e) => {
    e.preventDefault();
    e.currentTarget.classList.remove('dragover');
    
    const files = e.dataTransfer.files;
    if (files.length > 0) {
        handleFile(files[0]);
    }
});

function handleFileSelect(event) {
    const file = event.target.files[0];
    if (file) {
        handleFile(file);
    }
}

function handleFile(file) {
    if (!file.name.endsWith('.json')) {
        showAlert('downloadAlert', 'Please select a JSON file', 'error');
        return;
    }
    
    selectedFile = file;
    document.getElementById('fileName').textContent = file.name;
    document.getElementById('fileSize').textContent = formatBytes(file.size);
    document.getElementById('fileInfo').style.display = 'block';
    
    showAlert('downloadAlert', `✅ File selected: ${file.name}`, 'success');
}

function formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}

async function processJSONFile() {
    if (!selectedFile) {
        showAlert('downloadAlert', 'Please select a file first', 'error');
        return;
    }
    
    if (selectedFile.size > 100 * 1024 * 1024) {
        if (!confirm('This file is quite large (' + formatBytes(selectedFile.size) + '). Processing may take a while or cause browser slowdown. Continue?')) {
            return;
        }
    }
    
    showAlert('downloadAlert', 'Reading file... This may take a while for large files.', 'info');
    
    try {
        const text = await selectedFile.text();
        showAlert('downloadAlert', 'Parsing JSON... Please wait.', 'info');
        
        const data = JSON.parse(text);
        
        // Detect format and extract records
        let records = [];
        let fileType = '';
        
        if (data.relations) {
            records = data.relations;
            fileType = 'Relationship';
        } else if (data.records) {
            records = data.records;
            fileType = 'LEI';
        } else if (data.data) {
            records = data.data;
            fileType = 'API';
        } else {
            throw new Error('Unknown JSON format');
        }
        
        showAlert('downloadAlert', `✅ Loaded ${records.length.toLocaleString()} ${fileType} records. Converting to CSV...`, 'success');
        
        // Convert to CSV
        const csv = convertToCSV(records, fileType);
        downloadCSV(csv, `gleif_${fileType.toLowerCase()}_data.csv`);
        
        showAlert('downloadAlert', `✅ Successfully exported ${records.length.toLocaleString()} records`, 'success');
        
    } catch (error) {
        showAlert('downloadAlert', `Error: ${error.message}`, 'error');
    }
}

function convertToCSV(records, fileType) {
    if (fileType === 'Relationship') {
        return convertRelationshipsToCSV(records);
    } else if (fileType === 'LEI') {
        return convertLEIToCSV(records);
    } else {
        return convertAPIToCSV(records);
    }
}

function convertRelationshipsToCSV(records) {
    const headers = ['Relationship_Type', 'Start_LEI', 'Start_Entity_Name', 'End_LEI', 'End_Entity_Name', 'Relationship_Status', 'Registration_Status'];
    let csv = headers.join(',') + '\n';
    
    for (let record of records) {
        try {
            const rr = record.RelationshipRecord;
            const rel = rr.Relationship;
            
            const getValue = (obj) => {
                if (typeof obj === 'object' && obj !== null && '$' in obj) {
                    return obj.$;
                }
                return obj || '';
            };
            
            const row = [
                getValue(rel.RelationshipType),
                getValue(rel.StartNode?.NodeID),
                getValue(rel.StartNode?.NodeName),
                getValue(rel.EndNode?.NodeID),
                getValue(rel.EndNode?.NodeName),
                getValue(rel.RelationshipStatus),
                getValue(rr.Registration?.RegistrationStatus)
            ];
            
            csv += row.map(escapeCSV).join(',') + '\n';
        } catch (error) {
            continue;
        }
    }
    
    return csv;
}

function convertLEIToCSV(records) {
    const headers = ['LEI', 'Legal_Name', 'Country', 'City', 'Category', 'Status'];
    let csv = headers.join(',') + '\n';
    
    for (let record of records) {
        try {
            const lei = record.LEIRecord;
            
            const getValue = (obj) => {
                if (typeof obj === 'object' && obj !== null && '$' in obj) {
                    return obj.$;
                }
                return obj || '';
            };
            
            const row = [
                getValue(lei.LEI),
                getValue(lei.Entity?.LegalName),
                getValue(lei.Entity?.LegalAddress?.Country),
                getValue(lei.Entity?.LegalAddress?.City),
                getValue(lei.Entity?.EntityCategory),
                getValue(lei.Registration?.RegistrationStatus)
            ];
            
            csv += row.map(escapeCSV).join(',') + '\n';
        } catch (error) {
            continue;
        }
    }
    
    return csv;
}

function convertAPIToCSV(records) {
    const headers = ['LEI', 'Legal_Name', 'Country', 'City', 'Category', 'Status'];
    let csv = headers.join(',') + '\n';
    
    for (let record of records) {
        try {
            const attrs = record.attributes;
            const entity = attrs.entity;
            
            const row = [
                attrs.lei || '',
                entity.legalName?.name || '',
                entity.legalAddress?.country || '',
                entity.legalAddress?.city || '',
                entity.category || '',
                attrs.registration?.status || ''
            ];
            
            csv += row.map(escapeCSV).join(',') + '\n';
        } catch (error) {
            continue;
        }
    }
    
    return csv;
}

function escapeCSV(str) {
    str = String(str);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
}

// ============================================================================
// EXPORT FUNCTIONS
// ============================================================================

function exportToCSV(type) {
    const data = type === 'lei' ? leiResults : nameSearchResults;
    
    if (data.length === 0) {
        alert('No data to export');
        return;
    }
    
    let csv = '';
    
    if (type === 'lei') {
        csv = 'LEI,Entity Name,Country,Entity Type,Ultimate Parent LEI,Ultimate Parent Name,Direct Parent LEI,Direct Parent Name,Fund Manager LEI,Fund Manager,Umbrella Fund LEI,Umbrella Fund,Status\n';
        
        for (let row of data) {
            csv += [
                row.lei,
                row.entityName,
                row.country,
                row.entityType,
                row.ultimateParentLEI,
                row.ultimateParentName,
                row.directParentLEI,
                row.directParentName,
                row.fundManagerLEI,
                row.fundManager,
                row.umbrellaFundLEI,
                row.umbrellaFund,
                row.status
            ].map(escapeCSV).join(',') + '\n';
        }
    } else {
        csv = 'LEI,Legal Name,Other Names,Country,City,Entity Type,Status\n';
        
        for (let row of data) {
            csv += [
                row.lei,
                row.legalName,
                row.allOtherNames ? row.allOtherNames.join('; ') : 'None',
                row.country,
                row.city,
                row.entityType,
                row.status
            ].map(escapeCSV).join(',') + '\n';
        }
    }
    
    downloadCSV(csv, `gleif_${type}_export_${new Date().getTime()}.csv`);
}

function downloadCSV(csv, filename) {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

function exportToExcel(type) {
    // For Excel export, we'll use CSV format with .xlsx extension
    // Most systems will open this correctly in Excel
    const data = type === 'lei' ? leiResults : nameSearchResults;
    
    if (data.length === 0) {
        alert('No data to export');
        return;
    }
    
    // Create HTML table for Excel
    let html = '<html><head><meta charset="utf-8"></head><body><table>';
    
    if (type === 'lei') {
        html += '<tr><th>LEI</th><th>Entity Name</th><th>Country</th><th>Entity Type</th><th>Ultimate Parent LEI</th><th>Ultimate Parent Name</th><th>Direct Parent LEI</th><th>Direct Parent Name</th><th>Fund Manager LEI</th><th>Fund Manager</th><th>Umbrella Fund LEI</th><th>Umbrella Fund</th><th>Status</th></tr>';
        
        for (let row of data) {
            html += `<tr>
                <td>${escapeHTML(row.lei)}</td>
                <td>${escapeHTML(row.entityName)}</td>
                <td>${escapeHTML(row.country)}</td>
                <td>${escapeHTML(row.entityType)}</td>
                <td>${escapeHTML(row.ultimateParentLEI)}</td>
                <td>${escapeHTML(row.ultimateParentName)}</td>
                <td>${escapeHTML(row.directParentLEI)}</td>
                <td>${escapeHTML(row.directParentName)}</td>
                <td>${escapeHTML(row.fundManagerLEI)}</td>
                <td>${escapeHTML(row.fundManager)}</td>
                <td>${escapeHTML(row.umbrellaFundLEI)}</td>
                <td>${escapeHTML(row.umbrellaFund)}</td>
                <td>${escapeHTML(row.status)}</td>
            </tr>`;
        }
    } else {
        html += '<tr><th>LEI</th><th>Legal Name</th><th>Other Names</th><th>Country</th><th>City</th><th>Entity Type</th><th>Status</th></tr>';
        
        for (let row of data) {
            html += `<tr>
                <td>${escapeHTML(row.lei)}</td>
                <td>${escapeHTML(row.legalName)}</td>
                <td>${escapeHTML(row.allOtherNames ? row.allOtherNames.join('; ') : 'None')}</td>
                <td>${escapeHTML(row.country)}</td>
                <td>${escapeHTML(row.city)}</td>
                <td>${escapeHTML(row.entityType)}</td>
                <td>${escapeHTML(row.status)}</td>
            </tr>`;
        }
    }
    
    html += '</table></body></html>';
    
    const blob = new Blob([html], { type: 'application/vnd.ms-excel' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    
    link.setAttribute('href', url);
    link.setAttribute('download', `gleif_${type}_export_${new Date().getTime()}.xls`);
    link.style.visibility = 'hidden';
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

function escapeHTML(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

// Enable Enter key for search
document.getElementById('nameSearchInput').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        searchByName();
    }
});

console.log('GLEIF LEI Lookup Tool loaded successfully');
