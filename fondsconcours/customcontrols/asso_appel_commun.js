mviewer.customControls.asso_appel_commun = (function () {

    const _idlayer = "asso_appel_commun";
    const _layer = mviewer.getLayer(_idlayer);

    let noFilterLabel = "All";
    let logicalOperator = "AND";
    let countRequestId = 0;

    // Gestion des événements de la modale
    let modalKeydownHandler = null;
    let modalClickHandler = null;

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

                if (count === null || count === "") {
                    count = featureCollection.getAttribute(
                        "numberOfFeatures"
                    );
                }

                if (
                    count === null ||
                    count === "" ||
                    count === "unknown"
                ) {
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
    // Liste et sélection des projets
    // --------------------------------------------------

    const selectedProjects = new Map();

    const storageKey =
        "mviewer-asso-appel-commun-selection";


    function loadSelection() {

        try {

            const saved = JSON.parse(
                localStorage.getItem(storageKey) || "[]"
            );

            if (Array.isArray(saved)) {

                saved.forEach(project => {

                    if (project && project.key) {
                        selectedProjects.set(project.key, project);
                    }

                });

            }

        } catch (error) {

            console.warn(
                "Impossible de restaurer la sélection des projets :",
                error
            );

        }
    }


    function saveSelection() {

        try {

            localStorage.setItem(
                storageKey,
                JSON.stringify(Array.from(selectedProjects.values()))
            );

        } catch (error) {

            console.warn(
                "Impossible d'enregistrer la sélection des projets :",
                error
            );

        }
    }


    function getFeatureKey(feature) {

        const properties = feature.properties || {};

        return String(
            properties.id !== undefined && properties.id !== null
                ? properties.id
                : (feature.id || JSON.stringify(properties))
        );
    }


    function getProjectTitle(properties, featureKey) {

        const candidates = [
            "intitule_projet"
        ];

        for (const field of candidates) {

            if (
                properties[field] !== undefined &&
                properties[field] !== null &&
                String(properties[field]).trim() !== ""
            ) {
                return String(properties[field]);
            }

        }

        return "Projet " + featureKey;
    }


    function getProjectSummary(properties, featureKey) {

        return {
            key: featureKey,
            title: getProjectTitle(properties, featureKey),
            association: properties.porte_par || "",
            commune: properties.nom_commune || "",
            edition: properties.edition || "",
            domaine: properties.domaine || "",
            adresse: properties.adresse || "",
            beneficiaire: properties.comm_beneficiaire || "",
            subvention: properties.subvention ?? "",
            rayonnement: properties.rayonnement || properties.rayon || ""
        };
    }


    // --------------------------------------------------
    // Construction de l'URL WFS
    // --------------------------------------------------

    function getWfsUrl() {

        const params = _layer.layer.getSource().getParams();

        const layerName =
            params.LAYERS || "eq_autres:asso_appel_commun";

        const serviceUrl =
            "https://public.sig.rennesmetropole.fr/geoserver/ows";

        if (!layerName) {
            throw new Error("Nom de couche WFS indisponible.");
        }

        const url = new URL(serviceUrl);

        const wfsParams = new URLSearchParams({
            SERVICE: "WFS",
            VERSION: "2.0.0",
            REQUEST: "GetFeature",
            typeNames: layerName,
            outputFormat: "application/json",
            count: "1000"
        });

        if (params.CQL_FILTER) {
            wfsParams.set("CQL_FILTER", params.CQL_FILTER);
        }

        return url.origin + url.pathname + "?" + wfsParams.toString();
    }


    // --------------------------------------------------
    // Création d'un élément HTML sécurisé
    // --------------------------------------------------

    function createTextElement(tag, className, value) {

        const element = document.createElement(tag);

        if (className) {
            element.className = className;
        }

        element.textContent =
            value == null ? "" : String(value);

        return element;
    }


    // --------------------------------------------------
    // Affichage de la sélection personnelle
    // --------------------------------------------------

    function renderSelectedProjects() {

        const resultsList = document.getElementById(
            "asso-results-list"
        );

        const resultsContent = document.getElementById(
            "asso-results-content"
        );

        if (!resultsList || !resultsContent) return;

        let selectionPanel = document.getElementById(
            "asso-selection-panel"
        );

        if (!selectionPanel) {

            selectionPanel = document.createElement("section");

            selectionPanel.id = "asso-selection-panel";
            selectionPanel.className = "asso-selection-panel";

            selectionPanel.setAttribute(
                "aria-live",
                "polite"
            );

            resultsList.appendChild(selectionPanel);
        }

        selectionPanel.replaceChildren();

        const heading = createTextElement(
            "div",
            "results-title",
            "Ma sélection (" + selectedProjects.size + ")"
        );

        selectionPanel.appendChild(heading);

        if (selectedProjects.size === 0) {

            selectionPanel.appendChild(
                createTextElement(
                    "p",
                    "asso-selection-empty",
                    "Aucun projet ajouté à votre sélection."
                )
            );

            return;
        }

        selectedProjects.forEach(project => {

            const item = createTextElement(
                "div",
                "asso-project"
            );

            item.appendChild(
                createTextElement(
                    "strong",
                    "",
                    project.title
                )
            );

            const details = [];

            if (project.association) {
                details.push(project.association);
            }

            if (project.commune) {
                details.push(project.commune);
            }

            if (project.edition) {
                details.push("Édition " + project.edition);
            }

            if (project.domaine) {
                details.push(project.domaine);
            }

            if (details.length) {

                item.appendChild(
                    createTextElement(
                        "div",
                        "asso-project-detail",
                        details.join(" · ")
                    )
                );

            }

            const removeButton = createTextElement(
                "button",
                "btn btn-link btn-xs",
                "Retirer"
            );

            removeButton.type = "button";

            removeButton.addEventListener("click", () => {

                selectedProjects.delete(project.key);

                saveSelection();

                renderSelectedProjects();
                renderCurrentResults();

            });

            item.appendChild(removeButton);

            selectionPanel.appendChild(item);

        });


        // Actions sur la sélection
        const actions = createTextElement(
            "div",
            "asso-selection-actions"
        );

        const exportButton = createTextElement(
            "button",
            "btn btn-default btn-block",
            "Exporter ma sélection (CSV)"
        );

        exportButton.type = "button";

        exportButton.addEventListener(
            "click",
            exportSelectionCsv
        );

        actions.appendChild(exportButton);


        const clearButton = createTextElement(
            "button",
            "btn btn-link btn-block",
            "Vider ma sélection"
        );

        clearButton.type = "button";

        clearButton.addEventListener("click", () => {

            selectedProjects.clear();

            saveSelection();

            renderSelectedProjects();
            renderCurrentResults();

        });

        actions.appendChild(clearButton);

        selectionPanel.appendChild(actions);
    }


    // --------------------------------------------------
    // Affichage des projets correspondant aux filtres
    // --------------------------------------------------

    let currentFeatures = [];


    function renderCurrentResults() {

        const content = document.getElementById(
            "asso-results-content"
        );

        if (!content) return;

        content.replaceChildren();

        if (!currentFeatures.length) {

            content.appendChild(
                createTextElement(
                    "p",
                    "",
                    "Aucun projet correspondant aux filtres."
                )
            );

            renderSelectedProjects();

            return;
        }

        currentFeatures.forEach(feature => {

            const properties = feature.properties || {};

            const key = getFeatureKey(feature);

            const project = getProjectSummary(
                properties,
                key
            );

            const item = createTextElement(
                "div",
                "asso-project"
            );

            item.appendChild(
                createTextElement(
                    "strong",
                    "",
                    project.title
                )
            );

            const details = [];

            if (project.association) {
                details.push(project.association);
            }

            if (project.commune) {
                details.push(project.commune);
            }

            if (project.edition) {
                details.push("Édition " + project.edition);
            }

            if (project.domaine) {
                details.push(project.domaine);
            }

            if (details.length) {

                item.appendChild(
                    createTextElement(
                        "div",
                        "asso-project-detail",
                        details.join(" · ")
                    )
                );

            }

            const addButton = createTextElement(
                "button",
                "btn btn-default btn-xs",
                selectedProjects.has(key)
                    ? "Déjà dans ma sélection"
                    : "Ajouter à ma sélection"
            );

            addButton.type = "button";

            addButton.disabled = selectedProjects.has(key);

            addButton.addEventListener("click", () => {

                selectedProjects.set(key, project);

                saveSelection();

                renderCurrentResults();

            });

            item.appendChild(addButton);

            content.appendChild(item);

        });

        renderSelectedProjects();
    }


    // --------------------------------------------------
    // Récupération des projets via WFS
    // --------------------------------------------------

    function fetchCurrentResults() {

        const content = document.getElementById(
            "asso-results-content"
        );

        if (!content) return Promise.resolve();

        content.setAttribute("aria-busy", "true");

        content.textContent = "Chargement des projets…";

        return fetch(getWfsUrl())

            .then(response => {

                if (!response.ok) {
                    throw new Error("Erreur HTTP " + response.status);
                }

                return response.json();

            })

            .then(data => {

                if (!data || !Array.isArray(data.features)) {

                    throw new Error(
                        "Réponse GeoJSON invalide : tableau features absent."
                    );

                }

                currentFeatures = data.features;

                renderCurrentResults();

                if (
                    data.numberMatched &&
                    Number(data.numberMatched) > data.features.length
                ) {

                    content.appendChild(
                        createTextElement(
                            "p",
                            "asso-project-detail",
                            "Attention : seuls les 1 000 premiers résultats sont affichés."
                        )
                    );

                }

            })

            .catch(error => {

                console.error(
                    "Erreur lors de la récupération des projets :",
                    error
                );

                content.textContent =
                    "Impossible de charger les projets. Vérifiez la disponibilité du service WFS et le format GeoJSON.";

            })

            .finally(() => {

                content.setAttribute("aria-busy", "false");

            });
    }


    // --------------------------------------------------
    // Export CSV de la sélection
    // --------------------------------------------------

    function exportSelectionCsv() {

        const rows = [

            [
                "Intitulé du projet",
                "Association porteuse",
                "Commune",
                "Édition",
                "Thématique",
                "Adresse",
                "Bénéficiaire",
                "Subvention",
                "Rayonnement",
                "Identifiant"
            ]

        ];

        selectedProjects.forEach(project => {

            rows.push([

                project.title,
                project.association,
                project.commune,
                project.edition,
                project.domaine,
                project.adresse,
                project.beneficiaire,
                project.subvention,
                project.rayonnement,
                project.key

            ]);

        });

        const csv = "\uFEFF" + rows.map(row =>

            row.map(value =>

                '"' +
                String(value == null ? "" : value)
                    .replace(/"/g, '""') +
                '"'

            ).join(";")

        ).join("\r\n");

        const blob = new Blob(
            [csv],
            { type: "text/csv;charset=utf-8;" }
        );

        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");

        link.href = url;

        link.download =
            "ma_selection_projets_associations.csv";

        document.body.appendChild(link);

        link.click();

        link.remove();

        URL.revokeObjectURL(url);
    }


    // --------------------------------------------------
    // Gestion de la modale
    // --------------------------------------------------

    function getModalFocusableElements(modal) {

        return Array.from(
            modal.querySelectorAll(
                'a[href], button:not([disabled]), input:not([disabled]), ' +
                'select:not([disabled]), textarea:not([disabled]), ' +
                '[tabindex]:not([tabindex="-1"])'
            )
        ).filter(element => {

            return element.offsetWidth > 0 ||
                element.offsetHeight > 0 ||
                element === document.activeElement;

        });
    }


    function initModalEvents() {

        const modal = document.getElementById(
            "asso-results-modal"
        );

        if (!modal) return;

        // Éviter les écouteurs en double si init() est rappelé
        if (modalKeydownHandler) {
            document.removeEventListener(
                "keydown",
                modalKeydownHandler
            );
        }

        if (modalClickHandler) {
            modal.removeEventListener(
                "click",
                modalClickHandler
            );
        }


        // Gestion clavier : Échap et navigation du focus
        modalKeydownHandler = function (event) {

            if (modal.hidden) return;

            // Fermeture avec Échap
            if (event.key === "Escape") {

                event.preventDefault();

                mviewer.customControls[
                    _idlayer
                ].closeResults();

                return;
            }

            // Gestion du focus avec Tab
            if (event.key === "Tab") {

                const focusableElements =
                    getModalFocusableElements(modal);

                if (!focusableElements.length) {
                    event.preventDefault();
                    return;
                }

                const firstElement = focusableElements[0];

                const lastElement =
                    focusableElements[focusableElements.length - 1];

                if (
                    event.shiftKey &&
                    document.activeElement === firstElement
                ) {

                    event.preventDefault();

                    lastElement.focus();

                } else if (
                    !event.shiftKey &&
                    document.activeElement === lastElement
                ) {

                    event.preventDefault();

                    firstElement.focus();

                }

            }

        };

        document.addEventListener(
            "keydown",
            modalKeydownHandler
        );


        // Fermeture lors d'un clic sur l'arrière-plan
        modalClickHandler = function (event) {

            if (event.target === modal) {

                mviewer.customControls[
                    _idlayer
                ].closeResults();

            }

        };

        modal.addEventListener(
            "click",
            modalClickHandler
        );
    }


    // --------------------------------------------------
    // Initialisation de la sélection
    // --------------------------------------------------

    loadSelection();


    // --------------------------------------------------
    // API du custom control mViewer
    // --------------------------------------------------

    return {


        // --------------------------------------------------
        // Initialisation
        // --------------------------------------------------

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

                console.log(
                    `ccfilters manquant pour ${_idlayer}`
                );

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
                        Nombre de projets :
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


            // Bouton de réinitialisation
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


            // Insertion des filtres dans le custom control
            const container = document.querySelector(
                ".cql-filter-list>style"
            );

            if (container) {

                container.insertAdjacentHTML(
                    "afterend",
                    _html.join("\n")
                );

            } else {

                const filterList = document.querySelector(
                    ".cql-filter-list"
                );

                if (filterList) {

                    filterList.insertAdjacentHTML(
                        "beforeend",
                        _html.join("\n")
                    );

                }

            }


            // Initialisation de la modale
            initModalEvents();


            // Comptage initial
            updateResultCount();


            // Affichage de la sélection sauvegardée
            renderSelectedProjects();

        },


        // --------------------------------------------------
        // Application des filtres CQL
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


            // Actualisation de la liste si la modale est ouverte
            const modal = document.getElementById(
                "asso-results-modal"
            );

            if (modal && !modal.hidden) {

                fetchCurrentResults();

            }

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


        // --------------------------------------------------
        // Ouverture de la modale
        // --------------------------------------------------

        toggleResults: function () {

            const modal = document.getElementById(
                "asso-results-modal"
            );

            const button = document.getElementById(
                "asso-show-results"
            );

            const closeButton = document.getElementById(
                "asso-close-results"
            );

            if (!modal) return;


            // Si la modale est déjà ouverte, on la ferme
            if (!modal.hidden) {

                this.closeResults();

                return;

            }


            // Ouverture
            modal.hidden = false;


            if (button) {

                button.setAttribute(
                    "aria-expanded",
                    "true"
                );

            }


            // Chargement des projets
            fetchCurrentResults();


            // Placement du focus sur le bouton de fermeture
            if (closeButton) {

                closeButton.focus();

            }

        },


        // --------------------------------------------------
        // Fermeture de la modale
        // --------------------------------------------------

        closeResults: function () {

            const modal = document.getElementById(
                "asso-results-modal"
            );

            const button = document.getElementById(
                "asso-show-results"
            );

            if (!modal) return;


            // Fermeture
            modal.hidden = true;


            if (button) {

                button.setAttribute(
                    "aria-expanded",
                    "false"
                );

                // Restitution du focus au bouton d'ouverture
                button.focus();

            }

        },


        // --------------------------------------------------
        // Nettoyage des événements
        // --------------------------------------------------

        destroy: function () {

            const modal = document.getElementById(
                "asso-results-modal"
            );

            if (modalKeydownHandler) {

                document.removeEventListener(
                    "keydown",
                    modalKeydownHandler
                );

                modalKeydownHandler = null;

            }

            if (modal && modalClickHandler) {

                modal.removeEventListener(
                    "click",
                    modalClickHandler
                );

                modalClickHandler = null;

            }

        }

    };

})();