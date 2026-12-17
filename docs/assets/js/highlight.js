// The site's highlighter has no rules for OctaC or for the IR, so these blocks are colored here
// with the class names that the style sheet already knows.
(function () {
  function escape(text) {
    return text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  }

  var rules = {
    octac: /(\/\/.*)|("[^"\n]*")|\b(function|return|if|else|elseif|for|in|until|do|caseof|case|default|break|continue|and|or|not|is)\b|\b(i16|i32|i64|f16|f32|f64|bool|string|vector|matrix)\b|\b(true|false|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\b|\b([A-Za-z]\w*)(?=\s*\()/g,
    ir: /(;.*)|("[^"\n]*")|\b(function|frame|setup)\b|\b(i1|i16|i32|i64|f16|f32|f64|bool|ptr|void|slot|buffer)\b|(%\d+|\b\d+(?:\.\d+)?\b)|\b(b\d+)\b/g
  };
  var classes = ["c1", "s", "k", "kt", "m", "nf"];

  Object.keys(rules).forEach(function (language) {
    var blocks = document.querySelectorAll("code.language-" + language + ", .language-" + language + " code");
    blocks.forEach(function (code) {
      var text = code.textContent;
      var out = "";
      var last = 0;
      text.replace(rules[language], function () {
        var found = arguments[0];
        var at = arguments[arguments.length - 2];
        for (var group = 1; group <= classes.length; group++) {
          if (arguments[group] !== undefined) break;
        }
        out += escape(text.slice(last, at)) + '<span class="' + classes[group - 1] + '">' + escape(found) + "</span>";
        last = at + found.length;
        return found;
      });
      code.innerHTML = out + escape(text.slice(last));
      code.parentNode.classList.add("highlight"); // the theme colors tokens inside this class
    });
  });
})();
