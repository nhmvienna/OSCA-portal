// Define the searchModule as an Immediately Invoked Function Expression (IIFE)
let searchModule = (function () {

  // Function to initialize the search module
  function init() {
    // Attach a click event handler to the search button
    $('#searchButton').on('click', function () {
      searchQuery = $('#searchQuery').val(); // Get the search query from the input field
      searchPage = 1; // Reset the search page to the first page
      // $('input:checkbox').prop('checked', true); // Check all search sources

      $('.result-count').text(''); // Reset result counters
      filtersModule.clearFilters();

      search(searchQuery, searchSourceSelectedValue); // Perform the search
    });

    // Attach a keypress event handler to the search input field
    $('#searchQuery').on('keypress', function (event) {
      if (event.key === 'Enter') { // Check if the Enter key was pressed
        searchQuery = $('#searchQuery').val(); // Get the search query from the input field
        searchPage = 1; // Reset the search page to the first page
        // $('input:checkbox').prop('checked', true); // Check all search sources

        $('.result-count').text(''); // Reset result counters
        filtersModule.clearFilters();

        search(searchQuery, searchSourceSelectedValue); // Perform the search
      }
    });
  }

  function formatGbifQuery(rawQuery, strictPhrase) {
    const trimmed = (rawQuery || "").trim();
    if (!trimmed) return "";

    if (!strictPhrase) {
      return trimmed;
    }

    // Avoid double-wrapping if the user already entered surrounding quotes
    const alreadyQuoted = trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length > 1;
    const isMultiWord = /\s+/.test(trimmed);

    if (alreadyQuoted || !isMultiWord) {
      return trimmed;
    }

    // Escape any internal double quotes and wrap as a phrase
    const escaped = trimmed.replace(/"/g, '\\"');
    return `"${escaped}"`;
  }

  function buildGbifSearchUrl(query, strictPhrase, limit, offset) {
    const params = new URLSearchParams({
      basisOfRecord: "PRESERVED_SPECIMEN",
      publishingCountry: "AT",
      limit: String(limit),
      offset: String(offset),
      strict: "true"
    });

    const formattedQuery = formatGbifQuery(query, strictPhrase);
    if (formattedQuery) {
      params.set("q", formattedQuery);
    }

    return `https://api.gbif.org/v1/occurrence/search?${params.toString()}`;
  }

  /**
     * Performs a search across all sources
     * @param {string} query - The search words inputted by the user (can be scientific name or verbatim name).
     */
  function search(query) {
    currentResults = []; // Reset the current results array
    recordsPerPage = 300; // Set the number of records per page

    if (query) { // Check if a query is provided
      console.log('query', query);

      // Cancel all previous requests
      pendingSearchRequests.forEach(req => req.abort());
      pendingSearchRequests = [];

      $("#resultLoadingGBIF").hide(); // Hide the loading indicator for GBIF
      $("#resultLoadingGeocase").hide(); // Hide the loading indicator for Geocase
      $("#resultLoadingOSCA").hide(); // Hide the loading indicator for OSCA
      $("#resultLoadingEuropeana").hide(); // Hide the loading indicator for Europeana
      $("#resultLoadingDissco").hide(); // Hide the loading indicator for DiSSCo


      if ($('#search-source-osca').prop('checked')) { // Perform a search on the OSCA local data module

        $("#resultLoadingOSCA").show(); // Show the loading indicator for OSCA

        /*
        localDataModule.search(query, 'asc', searchPage - 1, recordsPerPage, '', function (results) {
          resultListModule.mergeResults(results, 3, query); // Merge the results into the result list module
          $("#resultLoadingOSCA").hide(); // Hide the loading indicator for OSCA
        });
        */


        const jwtToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJhcGlfa2V5XzEiLCJpc3MiOiJkYXRhLm9zY2Euc2NpZW5jZSIsImF1ZCI6ImRhdGEub3NjYS5zY2llbmNlIiwiZXhwIjoxODA4MzgzMDk3LCJpYXQiOjE3NzY4NDcwOTcsInNjb3BlIjoic2VhcmNoOnJlYWQiLCJhcGlfa2V5X2lkIjoxLCJkb21haW4iOiI0Ni4xMDEuMjE0LjI1In0.-1GXC7UUUo9lNZDv5sx6YWRn0lOKnDgktsXG5R6Lh0M';

        const cacheQuery = "SELECT * FROM data WHERE LOWER(scientificName) LIKE '%" + query.toLowerCase() + "%'"
        $.ajax({
          url: 'https://data.osca.science/api/search?q=' + encodeURIComponent(cacheQuery),
          method: 'GET',
          headers: {
            'Authorization': 'Bearer ' + jwtToken
          },
          success: function (response) {
            resultListModule.mergeResults(response.data, 7, 'hm'); // Merge the results into the result list module
            $("#resultLoadingOSCA").hide(); // Hide the loading indicator for OSCA
          },
          error: function (xhr, status, error) {
            console.error('Error:', error);
            $("#resultLoadingOSCA").hide(); // Hide the loading indicator for OSCA
          }
        });


      }

      if ($("#search-source-gbif").prop("checked")) {
        const strictPhrase = true // $("#search-strict-phrase-gbif").prop("checked");
        const initialUrl = buildGbifSearchUrl(query, strictPhrase, recordsPerPage, 0);

        let activeRequests = 0;
        let hadError = false;

        function finishOneRequest(failed) {
          if (failed) hadError = true;
          activeRequests = Math.max(0, activeRequests - 1);
          if (activeRequests === 0) {
            $("#resultLoadingGBIF").hide();
            if (hadError) {
              $("#resultCountGBIF").css("color", "red");
            }
          }
        }

        $("#resultLoadingGBIF").show();
        $("#resultCountGBIF").css("color", "");
        activeRequests += 1;

        const reqGBIF = $.get(initialUrl, function (data) {
          resultListModule.mergeResults(data, 1, "hm");

          const totalCount = Number(data.count) || 0;
          const totalPages = Math.ceil(totalCount / recordsPerPage);

          for (let page = 1; page < totalPages; page++) {
            const offset = page * recordsPerPage;
            const pageUrl = buildGbifSearchUrl(query, strictPhrase, recordsPerPage, offset);

            activeRequests += 1;
            const timerId = setTimeout(() => {
              const pageReq = $.get(pageUrl, function (pageData) {
                resultListModule.pushResults(pageData, 1, "hm");
              })
                .fail(function () {
                  hadError = true;
                })
                .always(function () {
                  finishOneRequest(false);
                });

              pendingSearchRequests.push(pageReq);
            }, page * 300);

            // Optional: track timerId if your search cancellation logic clears timeouts
            if (Array.isArray(pendingSearchTimers)) {
              pendingSearchTimers.push(timerId);
            }
          }
        })
          .fail(function () {
            hadError = true;
          })
          .always(function () {
            finishOneRequest(false);
          });

        pendingSearchRequests.push(reqGBIF);
      }

      if ($('#search-source-geocase').prop('checked')) { // Perform a search on the GeoCASE API
        $("#resultLoadingGeocase").show();
        const reqGeoCase = $.get("https://api.geocase.eu/v1/solr?sort=id%20asc&start=" + (searchPage - 1) * recordsPerPage + "&rows=" + recordsPerPage + "&q=" + encodeURIComponent(query), function (data) {
          resultListModule.mergeResults(data, 2, 'hm'); // Merge the results into the result list module
          $("#resultLoadingGeocase").hide(); // Hide the loading indicator for Geocase
        }).fail(function () {
          $("#resultLoadingGeocase").hide(); // Hide the loading indicator for Geocase
          $('#resultCountGeocase').css('color', 'red');
        });

        pendingSearchRequests.push(reqGeoCase);
      }


      if ($('#search-source-europeana').prop('checked')) { // Perform a search on the Europeana API
        $("#resultLoadingEuropeana").show(); // Show the loading indicator for Europeana
        const reqEuropeana = $.get("https://api.europeana.eu/record/v2/search.json?wskey=laniciri&theme=nature&qf=where:Austria&start=1&rows=" + (Math.floor(Math.random() * 21) + 80) + "&query=" + encodeURIComponent(query), function (data) {
          resultListModule.mergeResults(data, 5, 'hm'); // Merge the results into the result list module
          $("#resultLoadingEuropeana").hide(); // Hide the loading indicator for Europeana
        }).fail(function () {
          $("#resultLoadingEuropeana").hide(); // Hide the loading indicator for Europeana
          $('#resultCountEuropeana').css('color', 'red');
        });

        pendingSearchRequests.push(reqEuropeana);
      }

      if ($('#search-source-dissco').prop('checked')) { // Perform a search on the DiSSCo API
        $("#resultLoadingDissco").show(); // Show the loading indicator for DiSSCo https://sandbox.dissco.tech/api/digital-specimen/v1/search?q=
        //  https://disscover.dissco.eu/api/digital-specimen/v1/search?pageSize=100&pageNumber=1&q=
        const reqDissco = $.get("https://disscover.dissco.eu/api/digital-specimen/v1/search?pageSize=100&pageNumber=1&q=" + encodeURIComponent(query), function (data) {
          resultListModule.mergeResults(data, 6, 'hm'); // Merge the results into the result list module
          $("#resultLoadingDissco").hide(); // Hide the loading indicator for DiSSCo
        }).fail(function () {
          $("#resultLoadingDissco").hide(); // Hide the loading indicator for DiSSCo
          $('#resultCountDissco').css('color', 'red');
        });

        pendingSearchRequests.push(reqDissco);
      }



    }
  }


  // Expose only the necessary functions
  return {
    init: init, // Expose the init function
    search: search // Expose the search function
  };
})();