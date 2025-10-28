import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const App = () => {
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [stats, setStats] = useState({ polygons: 0, points: 0 });

  useEffect(() => {
    const loadData = async () => {
      try {
        console.log('Intentando cargar CSV...');
        
        const response = await fetch('/data/ultimo.csv');
        
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const csvData = await response.text();
        console.log('CSV cargado, primeros 200 caracteres:', csvData.substring(0, 200));
        
        const lines = csvData.trim().split('\n');
        console.log('Total de líneas:', lines.length);
        
        // Detectar separador
        const firstLine = lines[1];
        const separator = firstLine.includes('\t') ? '\t' : ';';
        console.log('Separador detectado:', separator === ';' ? 'punto y coma' : 'tabulación');
        
        // Agrupar por POLYGON_ID con nombre
        const polygons = {};
        const polygonNames = {};
        let totalPoints = 0;
        
        for (let i = 1; i < lines.length; i++) {
          const values = lines[i].split(separator);
          const cleanValues = values.map(v => v.trim().replace(/\r/g, ''));
          
          if (cleanValues.length < 4) {
            console.warn(`Línea ${i} inválida:`, cleanValues);
            continue;
          }
          
          const polygonId = cleanValues[0];
          const position = parseInt(cleanValues[1]);
          const lat = parseFloat(cleanValues[2]);
          const lng = parseFloat(cleanValues[3]);
          const polygonName = cleanValues[4] || `Polígono ${polygonId}`;
          
          if (isNaN(lat) || isNaN(lng)) {
            console.warn(`Coordenadas inválidas en línea ${i}:`, cleanValues);
            continue;
          }
          
          if (!polygonId || polygonId === '') {
            continue;
          }
          
          if (!polygons[polygonId]) {
            polygons[polygonId] = [];
            polygonNames[polygonId] = polygonName;
          }
          
          polygons[polygonId].push({ lat, lng, position });
          totalPoints++;
        }
        
        // Ordenar por posición
        Object.keys(polygons).forEach(polygonId => {
          polygons[polygonId].sort((a, b) => a.position - b.position);
        });
        
        console.log('Polígonos encontrados:', Object.keys(polygons));
        console.log('Total puntos procesados:', totalPoints);
        
        if (Object.keys(polygons).length === 0) {
          throw new Error('No se encontraron polígonos válidos en el CSV');
        }
        
        // Inicializar mapa
        if (!mapInstanceRef.current) {
          const map = L.map(mapRef.current).setView([14.5, -87.5], 7);
          
          L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap contributors',
            maxZoom: 19
          }).addTo(map);
          
          mapInstanceRef.current = map;
        }
        
        // Colores
        const colors = [
          '#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8',
          '#F7DC6F', '#BB8FCE', '#85C1E2', '#F8B739', '#52BE80',
          '#EC7063', '#5DADE2', '#F39C12', '#8E44AD', '#16A085',
          '#E74C3C', '#3498DB', '#2ECC71', '#F1C40F', '#9B59B6'
        ];
        
        // Dibujar polígonos
        let drawnPolygons = 0;
        const allCoords = [];
        
        Object.keys(polygons).forEach((polygonId, index) => {
          const points = polygons[polygonId];
          const coords = points.map(p => [p.lat, p.lng]);
          const color = colors[index % colors.length];
          const name = polygonNames[polygonId];
          
          console.log(`Dibujando polígono ${polygonId} (${name}) con ${coords.length} puntos`);
          
          const polygon = L.polygon(coords, {
            color: color,
            fillColor: color,
            fillOpacity: 0.5,
            weight: 2
          }).addTo(mapInstanceRef.current);
          
          // Popup al hacer clic
          polygon.bindPopup(`
            <div style="font-family: sans-serif;">
              <b>${name}</b><br>
              <small>ID: ${polygonId} | ${coords.length} puntos</small>
            </div>
          `);
          
          // Solo mostrar etiqueta si el nombre empieza con "Ruta" (case insensitive)
          if (name.toLowerCase().startsWith('ruta')) {
            // Calcular el centro del bounding box
            const bounds = polygon.getBounds();
            const center = bounds.getCenter();
            
            // Crear etiqueta con flecha apuntando hacia abajo
            const label = L.divIcon({
              className: 'polygon-label',
              html: `<div style="
                display: flex;
                flex-direction: column;
                align-items: center;
                font-family: sans-serif;
              ">
                <div style="
                  background: white;
                  padding: 2px 6px;
                  border-radius: 3px;
                  border: 1.5px solid ${color};
                  font-weight: bold;
                  font-size: 9px;
                  white-space: nowrap;
                  box-shadow: 0 1px 3px rgba(0,0,0,0.4);
                  color: #333;
                ">${name}</div>
                <div style="
                  width: 0;
                  height: 0;
                  border-left: 4px solid transparent;
                  border-right: 4px solid transparent;
                  border-top: 6px solid ${color};
                  margin-top: -1px;
                "></div>
              </div>`,
              iconSize: null,
              iconAnchor: [0, 0]
            });
            
            L.marker(center, { icon: label }).addTo(mapInstanceRef.current);
          }
          
          drawnPolygons++;
          allCoords.push(...coords);
        });
        
        console.log(`Total polígonos dibujados: ${drawnPolygons}`);
        
        // Ajustar vista
        if (allCoords.length > 0) {
          mapInstanceRef.current.fitBounds(allCoords, { padding: [50, 50] });
        }
        
        setStats({ 
          polygons: Object.keys(polygons).length, 
          points: totalPoints 
        });
        setLoading(false);
        
      } catch (error) {
        console.error('Error completo:', error);
        setError(error.message);
        setLoading(false);
      }
    };
    
    loadData();
    
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  return (
    <div style={{ width: '100%', height: '100vh', display: 'flex', flexDirection: 'column' }}>
      
      {loading && (
        <div style={{ 
          position: 'absolute', 
          top: '50%', 
          left: '50%', 
          transform: 'translate(-50%, -50%)',
          background: 'white',
          padding: '1rem',
          borderRadius: '0.5rem',
          boxShadow: '0 4px 6px rgba(0,0,0,0.1)',
          zIndex: 1000
        }}>
          Cargando mapa...
        </div>
      )}
      
      {error && (
        <div style={{ 
          position: 'absolute', 
          top: '50%', 
          left: '50%', 
          transform: 'translate(-50%, -50%)',
          background: '#fee',
          color: '#c00',
          padding: '1rem',
          borderRadius: '0.5rem',
          boxShadow: '0 4px 6px rgba(0,0,0,0.1)',
          zIndex: 1000,
          maxWidth: '500px'
        }}>
          <strong>Error:</strong> {error}
          <br/><br/>
          <small>Revisa la consola (F12) para más detalles</small>
        </div>
      )}
      
      <div ref={mapRef} style={{ flex: 1 }} />
    </div>
  );
};

export default App;