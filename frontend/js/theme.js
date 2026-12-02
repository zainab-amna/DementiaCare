document.addEventListener("DOMContentLoaded", function () {

    const themeSelect = document.getElementById("themeSelect");

    const systemTheme = window.matchMedia(
        "(prefers-color-scheme: dark)"
    );

    function applyTheme(theme) {

        const useDark =
            theme === "dark" ||
            (theme === "system" && systemTheme.matches);

        document.body.classList.toggle("dark", useDark);
    }

    // Load the saved theme
    const savedTheme = localStorage.getItem("dementiaTheme") || "system";

    if (themeSelect) {
        themeSelect.value = savedTheme;

        // Save and apply the selected theme
        themeSelect.addEventListener("change", function () {

            const selectedTheme = this.value;

            localStorage.setItem("dementiaTheme", selectedTheme);

            applyTheme(selectedTheme);
        });
    }

    // Apply theme on page load
    applyTheme(savedTheme);

    // Follow device appearance when System is selected
    systemTheme.addEventListener("change", function () {

        const selectedTheme =
            localStorage.getItem("dementiaTheme") || "system";

        if (selectedTheme === "system") {
            applyTheme("system");
        }
    });

});