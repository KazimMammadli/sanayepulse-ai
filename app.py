import pandas as pd
import streamlit as st

st.set_page_config(page_title="SənayePulse AI", layout="wide")


@st.cache_data
def load_oee():
    df = pd.read_csv("data/OEEdataset.csv", encoding="utf-8-sig").dropna(subset=["OEE"])
    df["date"] = pd.to_datetime(df["shiftDate"], format="%m/%d/%y")
    return df


st.title("SənayePulse AI")
oee = load_oee()
st.line_chart(oee, x="date", y=["OEE", "Availability", "Performance", "Quality"])
