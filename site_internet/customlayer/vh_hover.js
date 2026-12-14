
/*
 * ============================================================================
 * Nom du fichier : vh_hover.js
 * Objet          : Infobulle au survol du réseau de viabilité hivernale
 * Application    : MViewer 4.1
 * Référent       : Arnaud LECLERE - SDTIG
 *
 * Source WFS :
 * https://public.sig.rennesmetropole.fr/geoserver/ows
 *
 * Couche :
 * trp_rout:v_voirie_circuit_vh
 *
 * Champ utilisé :
 * nom_voie
 * ============================================================================
 */

// Identifiant correspondant à la couche XML
const layerId = "vh_hover";

// Paramètres du service WFS
const wfsUrl = "https://public.sig.rennesmetropole.fr/geoserver/ows";
const typeName = "trp_rout:v_voirie_circuit_vh";
const projection = "EPSG:3857";

// Format GeoJSON
const geojsonFormat = new ol.format.GeoJSON({
    dataProjection: projection,
    featureProjection: projection
});

// Source vectorielle WFS
const source = new ol.source.Vector({

    // Chargement uniquement des tronçons présents
    // dans l'emprise affichée
    strategy: ol.loadingstrategy.bbox,

    url: function(extent) {

        const bbox = extent.join(",") + "," + projection;

        return wfsUrl +
            "?service=WFS" +
            "&version=1.1.0" +
            "&request=GetFeature" +
            "&typeName=" + encodeURIComponent(typeName) +
            "&srsName=" + encodeURIComponent(projection) +
            "&outputFormat=application%2Fjson" +
            "&maxFeatures=5000" +
            "&bbox=" + encodeURIComponent(bbox);
    },

    format: geojsonFormat,

    wrapX: false

});

// Style technique :
// Trait presque transparent permettant la détection
// des tronçons au survol sans modifier leur apparence WMS.
const hoverStyle = new ol.style.Style({
    stroke: new ol.style.Stroke({
        color: "rgba(0,0,0,0.01)",
        width: 8
    })
});

// Création de la couche vectorielle
const layer = new ol.layer.Vector({

    source: source,

    style: hoverStyle,

    visible: true,

    zIndex: 1000

});

// Enregistrement de la couche dans MViewer
new CustomLayer(layerId, layer);
