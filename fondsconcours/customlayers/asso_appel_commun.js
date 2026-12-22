mviewer.customLayers.asso_appel_commun = (function () {
  const data_url =
    "https://public.sig.rennesmetropole.fr/geoserver/wfs?service=WFS&version=1.0.0&request=GetFeature&typeNames=eq_autres:asso_appel_commun&outputFormat=application/json&srsname=EPSG:3857";
  const markercolor = "#439147";

  function pctStyle() {
    const style = new ol.style.Style({
      image: new ol.style.Icon({
        color: markercolor,
        crossOrigin: "anonymous",
        scale: 1,
        anchor: [0.5, 1],
        src: "apps/site_internet/customlayer/picture/marker.svg",
      }),
    });
    return [style];
  }

  const dataLayer = new ol.layer.Vector({
    source: new ol.source.Vector({
      url: data_url,
      format: new ol.format.GeoJSON(),
      loader: () => {
        // permet d'éviter le bug de features chargées en double
        fetch(data_url)
          .then((r) => r.json())
          .then((r) => {
            //console.log("Load features ete_au_vert"); // ==> Exécuté 2x parfois
            // nettoie la layer
            mviewer.getLayer("asso_appel_commun").layer.getSource().clear();
            // charge les features
            const features = dataLayer.getSource().getFormat().readFeatures(r);
            dataLayer.getSource().addFeatures(features);
          });
      },
    }),
    style: pctStyle,
  });

  return {
    layer: dataLayer,
  };
})();
