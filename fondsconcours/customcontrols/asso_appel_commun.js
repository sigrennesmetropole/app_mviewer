mviewer.customControls.asso_appel_commun = (function () {

    const _idlayer = "asso_appel_commun";
    const _layer = mviewer.getLayer(_idlayer);

    let noFilterLabel = "All";
    let logicalOperator = "AND";
    let countRequestId = 0;

    // --------------------------------------------------
    // Calcul du nombre de résultats avec GeoServer WFS
    // --------------------------------------------------

    function updateResultCount() {

        const countElement = document.getElementById(
            "asso-result-count"
        );

        if (!countElement) return;

        const source = _layer.layer.getSource();
        const params = source.getParams();

        const layerName = params.LAYERS;

        const sourceUrls = source.getUrls
            ? source.getUrls()
            : null;

        const serviceUrl = sourceUrls && sourceUrls.length
            ? sourceUrls[0]
            : source.getUrl();

        if (!serviceUrl || !layerName) {
            countElement.textContent = "Indisponible";
            return;
        }

        const requestId = ++countRequestId;

        countElement.textContent = "...";

        const url = new URL(serviceUrl, window.location.href);

        const wfsParams = new URLSearchParams({
            SERVICE: "WFS",
            VERSION: "2.0.0",
            REQUEST: "GetFeature",
            typeNames: layerName,
            resultType: "hits"
        });

        // Reprise du filtre CQL appliqué à la carte
        if (params.CQL_FILTER) {
            wfsParams.set("CQL_FILTER", params.CQL_FILTER);
        }

        fetch(url.origin + url.pathname + "?" + wfsParams.toString())
            .then(response => {

                if (!response.ok) {
                    throw new Error("Erreur HTTP " + response.status);
                }

                return response.text();
            })
            .then(xml => {

                // Ignorer les réponses devenues obsolètes
                if (requestId !== countRequestId) return;

                const doc = new DOMParser().parseFromString(
                    xml,
                    "application/xml"
                );

                if (doc.querySelector("parsererror")) {
                    throw new Error("Réponse XML invalide");
                }

                const featureCollection =
                    doc.getElementsByTagNameNS(
                        "http://www.opengis.net/wfs/2.0",
                        "FeatureCollection"
                    )[0] ||
                    doc.getElementsByTagName(
                        "wfs:FeatureCollection"
                    )[0] ||
                    doc.getElementsByTagName(
                        "FeatureCollection"
                    )[0];

                if (!featureCollection) {
                    throw new Error("FeatureCollection introuvable");
                }

                let count = featureCollection.getAttribute(
                    "numberMatched"
                );

                // Compatibilité avec certaines réponses WFS 1.x
                if (count === null || count === "") {
                    count = featureCollection.getAttribute(
                        "numberOfFeatures"
                    );
                }

                if (count === null || count === "" || count === "unknown") {
                    throw new Error("Nombre de résultats indisponible");
                }

                countElement.textContent =
                    Number(count).toLocaleString("fr-FR");

            })
            .catch(error => {

                if (requestId !== countRequestId) return;

                console.error(
                    "Erreur lors du comptage des résultats :",
                    error
                );

                countElement.textContent = "Indisponible";
            });
    }

    // --------------------------------------------------
    // Construction des filtres
    // --------------------------------------------------

    return {

        init: function () {

            const _html = [];
            let filters = [];

            if (_layer.ccfilters && _layer.ccfilters.filter) {

                if (!Array.isArray(_layer.ccfilters.filter)) {
                    _layer.ccfilters.filter = [
                        _layer.ccfilters.filter
                    ];
                }

                if (_layer.ccfilters.logicaloperator) {
                    logicalOperator =
                        _layer.ccfilters.logicaloperator;
                }

                if (_layer.ccfilters.nofilterlabel) {
                    noFilterLabel =
                        _layer.ccfilters.nofilterlabel;
                }

                filters = _layer.ccfilters.filter.map(function (f) {
                    return {
                        label: f.label,
                        field: f.field,
                        values: f.values.split(","),
                        multiple: (
                            f.multiselection &&
                            f.multiselection === "true"
                        )
                    };
                });

            } else {
                console.log(`ccfilters manquant pour ${_idlayer}`);
            }

            // Création HTML des filtres
            filters.forEach(function (f) {

                const options = [];

                if (!f.multiple) {
                    options.push(
                        `<option>${noFilterLabel}</option>`
                    );
                }

                f.values.forEach(function (v) {
                    options.push(
                        `<option>${v.trim()}</option>`
                    );
                });

                _html.push(`
                    <div class="form-group">

                        <label for="${_idlayer}-${f.field}">
                            ${f.label} :
                        </label>

                        <div class="col-md-10 col-md-offset-1">

                            <select
                                ${f.multiple ? "multiple" : ""}
                                id="${_idlayer}-${f.field}"
                                data-source="${f.field}"
                                class="form-control cql-filter"
                                onchange="mviewer.customControls.${_idlayer}.filter(this);">

                                ${options.join("")}

                            </select>

                        </div>

                    </div>
                `);

            });

            // Compteur de résultats
            _html.push(`
                <div class="form-group"
                     style="
                        margin: 15px 5px;
                        padding: 12px;
                        background: #f2f4f6;
                        border-radius: 5px;
                        text-align: center;
                     ">

                    <span style="font-size:14px;">
                        Nombre de résultats :
                    </span>

                    <span
                        id="asso-result-count"
                        aria-live="polite"
                        style="
                            font-size: 22px;
                            font-weight: bold;
                            color: #387c65;
                            margin-left: 8px;
                        ">
                        Calcul...
                    </span>

                </div>
            `);

            // Bouton reset
            _html.push(`
                <div class="form-group text-center"
                     style="margin-top:15px;">

                    <button
                        type="button"
                        class="btn btn-default"
                        onclick="mviewer.customControls.${_idlayer}.resetFilters();">

                        Réinitialiser les filtres

                    </button>

                </div>
            `);

            const container = document.querySelector(
                ".cql-filter-list>style"
            );

            if (container) {

                container.insertAdjacentHTML(
                    "afterend",
                    _html.join("\n")
                );

            } else {

                document.querySelector(".cql-filter-list")
                    .insertAdjacentHTML(
                        "beforeend",
                        _html.join("\n")
                    );
            }

            // Comptage initial à l'ouverture
            updateResultCount();
        },

        // --------------------------------------------------
        // Application des filtres
        // --------------------------------------------------

        filter: function (element) {

            const _filter = [];

            const filterContainer = element.closest(
                ".cql-filter-list"
            );

            filterContainer.querySelectorAll(
                ".cql-filter"
            ).forEach(function (q) {

                const values = Array.from(q.selectedOptions)
                    .map(o => o.value.trim())
                    .filter(v => v && v !== noFilterLabel);

                if (values.length === 1) {

                    _filter.push(
                        `${q.dataset.source} = '${values[0].replace(/'/g, "''")}'`
                    );

                } else if (values.length > 1) {

                    const list = values.map(v =>
                        `'${v.replace(/'/g, "''")}'`
                    );

                    _filter.push(
                        `${q.dataset.source} IN (${list.join(",")})`
                    );
                }

            });

            const layer = _layer.layer;
            const source = layer.getSource();
            const params = source.getParams();

            params.t = Date.now();

            if (_filter.length > 0) {

                params.CQL_FILTER = _filter.join(
                    ` ${logicalOperator} `
                );

            } else {

                delete params.CQL_FILTER;
            }

            // Mise à jour de la carte
            source.updateParams(params);
            source.changed();

            // Mise à jour du compteur
            updateResultCount();
        },

        // --------------------------------------------------
        // Réinitialisation des filtres
        // --------------------------------------------------

        resetFilters: function () {

            const container = document.querySelector(
                ".cql-filter-list"
            );

            if (!container) return;

            container.querySelectorAll(
                "select.cql-filter"
            ).forEach(select => {

                if (select.multiple) {

                    Array.from(select.options).forEach(opt => {
                        opt.selected = false;
                    });

                } else {

                    select.selectedIndex = 0;
                }

            });

            // Une seule mise à jour après réinitialisation
            const firstFilter = container.querySelector(
                "select.cql-filter"
            );

            if (firstFilter) {
                this.filter(firstFilter);
            }

            console.log("Reset filtres OK");
        },

        destroy: function () {}

    };

})();
